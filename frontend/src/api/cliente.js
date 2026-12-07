import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

export const DEMO =
  import.meta.env.VITE_DEMO === '1' || import.meta.env.VITE_DEMO === 'true'

const DATA = `${import.meta.env.BASE_URL}data`

function queryString(params) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== '') qs.set(k, String(v))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

const temId = v => v !== null && v !== undefined && v !== ''

const slug = endpoint => endpoint.replace(/^\/api\//, '').replace(/\//g, '_')

function getReal(endpoint, params, signal) {
  return axios
    .get(`${BASE_URL}${endpoint}${queryString(params)}`, { signal })
    .then(r => r.data)
}

async function arquivo(nome, signal) {
  const r = await fetch(`${DATA}/${nome}.json`, { signal })
  if (!r.ok) throw new Error(`Modo demo: dados indisponíveis (${nome}).`)
  return r.json()
}

async function getDemo(endpoint, params, signal) {
  const ep = endpoint.replace(/^\/api\//, '')
  const id = params.municipioId

  // /municipios serve tanto a busca (?q=) quanto o lookup (?municipioId=).
  if (ep === 'municipios') {
    const lista = await arquivo('municipios', signal)
    if (temId(id)) return lista.filter(m => String(m.id) === String(id))

    const q = String(params.q ?? '').trim().toLowerCase()
    let res = lista
    if (params.uf) res = res.filter(m => m.uf === params.uf)
    if (q) res = res.filter(m => m.nome.toLowerCase().includes(q))
    const n = Number(params.limit)
    return Number.isInteger(n) && n > 0 ? res.slice(0, n) : res
  }

  const base = slug(endpoint)

  // Ranking: sem municipioId reúne os municípios do demo (a partir dos
  // arquivos por município, para incluir os que estão fora do top nacional).
  if (ep === 'indicadores/municipios') {
    if (temId(id)) return arquivo(`${base}__mun-${id}`, signal)

    const demo = await arquivo('municipios', signal)
    const linhas = await Promise.all(
      demo.map(m => arquivo(`${base}__mun-${m.id}`, signal).then(a => a[0])),
    )
    let res = linhas.filter(Boolean)

    if (params.uf) res = res.filter(l => l.uf === params.uf)

    const { orderBy, direcao } = params
    if (orderBy) {
      const sinal = direcao === 'asc' ? 1 : -1
      res = [...res].sort((a, b) => sinal * ((a[orderBy] ?? 0) - (b[orderBy] ?? 0)))
    }
    const n = Number(params.limit)
    return Number.isInteger(n) && n > 0 ? res.slice(0, n) : res
  }

  // Demais rotas: versão por município quando há id; senão a nacional.
  return arquivo(temId(id) ? `${base}__mun-${id}` : base, signal)
}

export function apiGet(endpoint, params = {}, { signal } = {}) {
  return DEMO ? getDemo(endpoint, params, signal) : getReal(endpoint, params, signal)
}
