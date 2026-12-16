import unittest
from unittest.mock import patch, AsyncMock
import httpx
from fastapi.testclient import TestClient
from cnes_service.parsers import professionals, teams, members, LayoutError, link_teams
from api.cnes import app, collect_unit, training_unit, _cache


class CnesTests(unittest.TestCase):
    def test_explicit_no_teams_is_valid_for_secretariat(self):
        html = '<html><title>CnesWeb</title><table><tr><td>Estabelecimento não possui Equipes</td></tr></table></html>'
        self.assertEqual(teams(html), [])

    def test_empty_or_error_team_page_is_not_no_teams(self):
        for html in ['<html></html>', '<html>Serviço indisponível</html>', '<html>Não encontrado</html>']:
            with self.subTest(html=html), self.assertRaises(LayoutError):
                teams(html)

    def test_explicit_team_without_members_is_valid(self):
        self.assertEqual(members('<html><table><tr><td>Equipe não possui Profissionais</td></tr></table></html>'), [])
        with self.assertRaises(LayoutError):
            members('<html>Serviço indisponível</html>')

    def test_rejects_unknown_cnes_and_missing_session(self):
        with TestClient(app) as client:
            self.assertEqual(client.get('/api/cnes?cnes=123').status_code, 422)
            self.assertEqual(client.get('/api/cnes?cnes=6305245').status_code, 401)

    def test_municipal_training_cnes_uses_only_training_backend(self):
        original = httpx.AsyncClient
        hosts = []

        def respond(request):
            hosts.append(request.url.host)
            if request.url.path.endswith('/user'):
                return httpx.Response(200, json={'id': 'usuario-ficticio'})
            return httpx.Response(200, json=[{
                'roles': ['administrador'], 'disabled_at': None,
                'must_change_password': False, 'institutional_cnes_unit_id': None,
            }])

        with patch('api.cnes.TRAINING_SUPABASE', 'https://treinamento.invalid'), patch(
            'api.cnes.httpx.AsyncClient',
            lambda **kwargs: original(transport=httpx.MockTransport(respond), **kwargs),
        ), patch('api.cnes.collect_unit', new_callable=AsyncMock) as collect:
            with TestClient(app) as client:
                response = client.get('/api/cnes-treinamento?cnes=6305245', headers={
                    'Authorization': 'Bearer FICTICIO', 'apikey': 'PUBLICA-FICTICIA',
                })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(hosts, ['treinamento.invalid', 'treinamento.invalid'])
        self.assertEqual(response.json()['metadados']['fonte'], 'Dados fictícios de treinamento')
        collect.assert_not_awaited()

    def test_training_payload_passes_the_actual_preview_validator(self):
        import subprocess
        import json
        script = """
          import { apiCollection } from './supabase/functions/_shared/cnes-api.mjs';
          import { normalizeCollection } from './supabase/functions/_shared/cnes-review.mjs';
          import { readFileSync } from 'node:fs';
          const sample = JSON.parse(readFileSync(0, 'utf8'));
          const preview = await normalizeCollection(apiCollection(sample, '6305245'), ['6305245']);
          if (preview.items.length !== 1) throw Error('Amostra incompleta');
        """
        subprocess.run(['node', '--input-type=module', '-e', script],
                       input=json.dumps(training_unit('6305245')), text=True, check=True)

    def test_training_payload_has_only_the_fictitious_source(self):
        result = training_unit('6305245')
        self.assertEqual(result['cnes'], '6305245')
        self.assertEqual(result['metadados']['urls'], [])
        self.assertEqual(result['cadastro']['funcionarios'][0]['nome'], 'Profissional fictício SGFS')
        self.assertEqual(result['cadastro']['funcionarios'][0]['carga_horaria_semanal']['total'], 40)

    def test_changed_professional_layout_is_not_empty_success(self):
        html='<html><table><tr><td>Nome</td><td>CNS</td><td>CBO</td></tr><tr><td>TESTE</td><td>900000000000001</td><td>123456 - TESTE</td></tr></table></html>'
        with self.assertRaises(LayoutError):
            professionals(html)

    def test_departed_team_is_not_active_assignment(self):
        rows=[{'nome':'TESTE','cns':'1'}]
        link_teams(rows,[{'ine':'0000000001','nome':'TESTE','data_desativacao':'01/01/2020','profissionais':[{'cns':'1','data_desligamento':''}]}])
        self.assertEqual(rows[0]['equipes'], [])

    def test_rh_cannot_collect_and_admin_can(self):
        original=httpx.AsyncClient
        for role,expected in [('rh',403),('administrador',200)]:
            def respond(request):
                if request.url.path.endswith('/user'):
                    return httpx.Response(200,json={'id':'f0000000-0000-0000-0000-000000000001'})
                return httpx.Response(200,json=[{'roles':[role],'disabled_at':None,'must_change_password':False,'institutional_cnes_unit_id':None}])
            collect=AsyncMock(return_value={'metadados':{'completo_no_escopo_solicitado':True}})
            with patch('api.cnes.SUPABASE', 'http://backend.invalid'), patch('api.cnes.httpx.AsyncClient',lambda **kw:original(transport=httpx.MockTransport(respond),**kw)),patch('api.cnes.collect_unit',collect):
                with TestClient(app) as client:
                    response=client.get('/api/cnes?cnes=6305245',headers={'Authorization':'Bearer FICTICIO','apikey':'PUBLICA-FICTICIA'})
                self.assertEqual(response.status_code,expected)
                self.assertEqual(collect.await_count,1 if role=='administrador' else 0)


class CnesCollectionTests(unittest.IsolatedAsyncioTestCase):
    async def test_partial_collection_is_retried_whole_and_only_complete_is_cached(self):
        partial = {'profissionais': ['PARCIAL'], 'metadados': {'completo_no_escopo_solicitado': False}}
        complete = {'profissionais': ['COMPLETO'], 'metadados': {'completo_no_escopo_solicitado': True}}
        _cache.clear()
        with patch('api.cnes.CNESService') as service:
            service.return_value.consult = AsyncMock(side_effect=[partial, complete])
            self.assertEqual(await collect_unit('2126486'), complete)
            self.assertEqual(await collect_unit('2126486'), complete)
            self.assertEqual(service.return_value.consult.await_count, 2)
        _cache.clear()

    async def test_two_incomplete_attempts_are_not_cached_or_combined(self):
        partial = {'metadados': {'completo_no_escopo_solicitado': False}}
        _cache.clear()
        with patch('api.cnes.CNESService') as service:
            service.return_value.consult = AsyncMock(return_value=partial)
            self.assertEqual(await collect_unit('2126486'), partial)
            self.assertEqual(service.return_value.consult.await_count, 2)
            self.assertNotIn('2126486', _cache)


if __name__ == '__main__':
    unittest.main()
