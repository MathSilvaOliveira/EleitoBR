import { useState, useEffect, useRef } from 'react'
import { apiGet } from '../api/cliente'

function toQueryString(params) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== '') qs.set(k, String(v))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

export function useApi(endpoint, params = {}) {
  const chave = `${endpoint}${toQueryString(params)}`

  const [state, setState] = useState({
    chave:   null,
    data:    null,
    loading: true,
    error:   null,
  })

  const chaveAtualRef = useRef(null)

  useEffect(() => {
    chaveAtualRef.current = chave
    const controller      = new AbortController()

    apiGet(endpoint, params, { signal: controller.signal })
      .then(data => {
        if (chaveAtualRef.current !== chave) return
        setState({ chave, data, loading: false, error: null })
      })
      .catch(err => {
        // Cancelamento: axios (real) e fetch (demo) usam nomes diferentes.
        if (err?.name === 'CanceledError' || err?.name === 'AbortError') return
        if (chaveAtualRef.current !== chave) return
        setState({
          chave,
          data:    null,
          loading: false,
          error:   err.response?.data?.message ?? err.message,
        })
      })

    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])

  const loading = state.chave !== chave || state.loading

  return { data: state.data, loading, error: state.error }
}
