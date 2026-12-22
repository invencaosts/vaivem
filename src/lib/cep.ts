export interface CepResult {
  cep: string
  street: string
  district: string
  city: string
  state: string
}

async function buscarNaBrasilApi(cep: string): Promise<CepResult | null> {
  try {
    const response = await fetch(`https://brasilapi.com.br/api/cep/v2/${cep}`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return null
    const data = await response.json()
    return {
      cep,
      street: data.street || '',
      district: data.neighborhood || '',
      city: data.city || '',
      state: data.state || '',
    }
  } catch {
    return null
  }
}

async function buscarNoViaCep(cep: string): Promise<CepResult | null> {
  try {
    const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return null
    const data = await response.json()
    if (data.erro) return null
    return {
      cep,
      street: data.logradouro || '',
      district: data.bairro || '',
      city: data.localidade || '',
      state: data.uf || '',
    }
  } catch {
    return null
  }
}

export async function searchCep(cepRaw: string): Promise<CepResult | null> {
  const cep = cepRaw.replace(/\D/g, '')
  if (cep.length !== 8) return null

  const result = (await buscarNaBrasilApi(cep)) ?? (await buscarNoViaCep(cep))
  return result
}

