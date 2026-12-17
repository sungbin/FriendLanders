import { type Resident as Person, type Id } from './types-a';

export interface Resident {
  code: number;
}

export function rename(person: Person, next: Id): Person {
  person.name = next;
  return person;
}
