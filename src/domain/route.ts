export interface Point { latitude: number; longitude: number }

/** Minutos prometidos ao cliente, pelo prazo que a loja escreveu: "30 a 40 min" vira 40, "1h30" vira 90. */
export function promisedMinutes(text: string | null): number | null {
  if (!text) return null
  const values = [...text.toLowerCase().matchAll(/(\d+)\s*(?:h(?:oras?|rs?)?\s*(\d+)?|)/g)].map(([whole, first, rest]) =>
    /h/.test(whole) ? Number(first) * 60 + Number(rest ?? 0) : Number(first)
  )
  const longest = Math.max(0, ...values)
  return longest > 0 && longest <= 24 * 60 ? longest : null
}

/** Tempo parado em cada entrega: estacionar, chamar e receber. */
export const STOP_SECONDS = 180
/** Um segundo de atraso pesa como cinco de rua: vale um desvio para cumprir o prazo. */
const LATE_WEIGHT = 5
const EXACT_LIMIT = 8

interface Input {
  /** Segundos entre pontos. Com `hasOrigin`, a posição 0 é de onde o entregador sai. */
  seconds: number[][]
  hasOrigin: boolean
  /** Segundos a partir de agora até o prazo de cada parada; null = sem prazo. Já vencido é negativo. */
  deadlines: (number | null)[]
}

/** Ordem das paradas que termina mais cedo pesando os atrasos, e o segundo da chegada em cada uma. */
export function bestRoute({ seconds, hasOrigin, deadlines }: Input): { order: number[]; arrivals: number[] } {
  const total = deadlines.length
  const leg = (from: number, to: number) => {
    if (from < 0) return hasOrigin ? seconds[0][to + 1] : 0
    return hasOrigin ? seconds[from + 1][to + 1] : seconds[from][to]
  }
  const lateness = (stop: number, at: number) => (deadlines[stop] === null ? 0 : Math.max(0, at - deadlines[stop]))
  const walk = (order: number[]) => {
    let at = 0
    let late = 0
    const arrivals = order.map((stop, index) => {
      at += leg(index === 0 ? -1 : order[index - 1], stop)
      late += lateness(stop, at)
      const arrival = at
      at += STOP_SECONDS
      return arrival
    })
    return { arrivals, cost: at + late * LATE_WEIGHT }
  }

  // Vizinho mais próximo dá um bom ponto de partida.
  let best: number[] = []
  while (best.length < total) {
    const left = deadlines.map((_, i) => i).filter((i) => !best.includes(i))
    best.push(left.reduce((a, b) => (leg(best.at(-1) ?? -1, b) < leg(best.at(-1) ?? -1, a) ? b : a)))
  }
  let cost = walk(best).cost

  if (total <= EXACT_LIMIT) {
    // Poucas paradas: testa todas as ordens, abandonando as que já passaram do melhor custo.
    const visit = (order: number[], at: number, late: number) => {
      if (at + late * LATE_WEIGHT >= cost) return
      if (order.length === total) {
        best = order
        cost = at + late * LATE_WEIGHT
        return
      }
      for (let stop = 0; stop < total; stop++) {
        if (order.includes(stop)) continue
        const arrival = at + leg(order.at(-1) ?? -1, stop)
        visit([...order, stop], arrival + STOP_SECONDS, late + lateness(stop, arrival))
      }
    }
    visit([], 0, 0)
  } else {
    // Muitas: muda uma parada de lugar ou inverte um trecho enquanto melhorar.
    for (let improved = true; improved; ) {
      improved = false
      for (let i = 0; i < total; i++) {
        for (let j = 0; j < total; j++) {
          if (i === j) continue
          const moved = best.filter((_, k) => k !== i)
          moved.splice(j, 0, best[i])
          const options = [moved]
          if (i < j) options.push([...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)])
          for (const option of options) {
            const next = walk(option).cost
            if (next < cost - 0.5) {
              best = option
              cost = next
              improved = true
            }
          }
        }
      }
    }
  }
  return { order: best, arrivals: walk(best).arrivals }
}

/** Distância em linha reta, em metros. */
export function straightMetres(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h))
}
/** Sem o serviço de ruas: a rua dá voltas (1,4x) e a moto faz uns 25 km/h na cidade. */
export const roughMetres = (a: Point, b: Point) => straightMetres(a, b) * 1.4
export const roughSeconds = (a: Point, b: Point) => roughMetres(a, b) / 7
