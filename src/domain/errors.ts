/** Regra de negócio violada. `message` pode ser mostrada ao usuário. */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
    this.name = 'DomainError'
  }
}
