// scripts/export-demo-data.js
//
// Passo 2 do deploy com recorte reduzido: congela as respostas REAIS da API
// em arquivos JSON estáticos, para o front consumir no "modo demo" (passo 3).
//
// Pré-requisitos:
//   1. Node 18+ (usa o fetch global)
//   2. Sistema completo rodando local: `docker compose up` (banco cheio + API)
//
// Uso:
//   node scripts/export-demo-data.js
//   (ou) API_URL=http://localhost:3001/api node scripts/export-demo-data.js
//
// AJUSTE ANTES DE RODAR (marcado com //  >>> AJUSTE):
//   - A porta/base da API (API_URL)
//   - O formato da resposta de /municipios (array? { items: [] }? campo id/municipioId/codigo?)
//   - A lista de endpoints, caso os nomes das suas rotas sejam diferentes

import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

//  >>> AJUSTE: base da API (veja a porta no seu docker-compose.yml)
const API = process.env.API_URL ?? 'http://localhost:3001/api';

//  >>> AJUSTE: onde o front lê os JSON no modo demo
const OUT = path.resolve('frontend/public/data');

// Municípios do demo. O id é resolvido pela busca, não precisa cravar.
const DEMO_MUNICIPIOS = [
  { nome: 'São Paulo', uf: 'SP' },
  { nome: 'Campinas',  uf: 'SP' },
  { nome: 'Salvador',  uf: 'BA' },
  { nome: 'Marília',   uf: 'SP' },
];

// Rotas de visão nacional (sem filtro de município).
const NACIONAIS = [
  'resumo',
  'genero',
  'escolaridade',
  'regioes',
  'cruzamentos/genero-faixa',
  'cruzamentos/escolaridade-faixa',
  'cruzamentos/escolaridade-genero',
  'perfil-social',
  'exterior',
  'importacao',
  // ranking nacional: limite para o arquivo não ficar enorme
  'indicadores/municipios?limit=50',
];

// Rotas que variam por município (recebem municipioId).
// Cobrem tanto o painel (quando um município é selecionado) quanto a tela de comparação.
const POR_MUNICIPIO = [
  'resumo',
  'genero',
  'escolaridade',
  'cruzamentos/genero-faixa',
  'cruzamentos/escolaridade-faixa',
  'cruzamentos/escolaridade-genero',
  'indicadores/municipios',
  'perfil-social',
];

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
  return r.json();
}

// endpoint -> nome de arquivo determinístico.
// "cruzamentos/genero-faixa?limit=50" -> "cruzamentos_genero-faixa"
function slug(endpoint) {
  return endpoint.split('?')[0].replace(/\//g, '_');
}

// acrescenta um parâmetro de query a um endpoint que já pode ter "?"
function withParam(endpoint, param) {
  return endpoint.includes('?') ? `${endpoint}&${param}` : `${endpoint}?${param}`;
}

async function main() {
  await mkdir(OUT, { recursive: true });

  // 1) Visão nacional
  for (const ep of NACIONAIS) {
    const data = await getJson(`${API}/${ep}`);
    await writeFile(path.join(OUT, `${slug(ep)}.json`), JSON.stringify(data));
    console.log('nacional   ', ep);
  }

  // 2) Resolver os IDs dos municípios pelo endpoint de busca
  const municipios = [];
  for (const m of DEMO_MUNICIPIOS) {
    const res = await getJson(`${API}/municipios?q=${encodeURIComponent(m.nome)}`);

    //  >>> AJUSTE: adeque ao formato real da sua resposta de /municipios.
    //  Ex.: se vier { items: [...] }, troque `res` por `res.items`.
    const lista = Array.isArray(res) ? res : (res.items ?? res.data ?? []);
    const achado =
      lista.find((x) => (x.uf ?? x.sigla_uf) === m.uf) ?? lista[0];

    if (!achado) throw new Error(`Município não encontrado na busca: ${m.nome}-${m.uf}`);

    //  >>> AJUSTE: nome do campo de id (id / municipioId / codigo)
    const id = achado.id ?? achado.municipioId ?? achado.codigo;
    municipios.push({ nome: m.nome, uf: m.uf, id });
    console.log('resolvido  ', `${m.nome}-${m.uf}`, '-> id', id);
  }

  // Lista dos municípios do demo, para o seletor do front no modo demo
  await writeFile(path.join(OUT, 'municipios.json'), JSON.stringify(municipios));

  // 3) Por município
  for (const m of municipios) {
    for (const ep of POR_MUNICIPIO) {
      const url = `${API}/${withParam(ep, `municipioId=${m.id}`)}`;
      const data = await getJson(url);
      await writeFile(
        path.join(OUT, `${slug(ep)}__mun-${m.id}.json`),
        JSON.stringify(data),
      );
      console.log('municipio  ', m.nome, ep);
    }
  }

  console.log(`\nPronto. ${NACIONAIS.length + 1 + municipios.length * POR_MUNICIPIO.length} arquivos em ${OUT}`);
}

main().catch((e) => {
  console.error('Falhou:', e.message);
  process.exit(1);
});