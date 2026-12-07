// Congela as respostas reais da API em JSONs estáticos, para o front consumir
// no modo demo (VITE_DEMO=1). Requer o sistema rodando local: `docker compose up`.
// Uso: node scripts/export-demo-data.js

import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const API = process.env.API_URL ?? 'http://localhost:3001/api';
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
    const lista = await getJson(`${API}/municipios?q=${encodeURIComponent(m.nome)}`);
    const achado = lista.find((x) => x.uf === m.uf) ?? lista[0];

    if (!achado) throw new Error(`Município não encontrado na busca: ${m.nome}-${m.uf}`);

    municipios.push({ nome: m.nome, uf: m.uf, id: achado.id });
    console.log('resolvido  ', `${m.nome}-${m.uf}`, '-> id', achado.id);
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