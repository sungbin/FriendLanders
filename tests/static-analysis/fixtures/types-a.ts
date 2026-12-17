export interface Resident {
  readonly id: string;
  name?: string;
  home: { x: number; y: number };
}

export type Id = string;
export type Point = { x: number; y: number };
export type Status = 'idle' | 'moving';
export type Labeled = Point & { label: string };
export type Ids = string[];
export type Pair = [string, number];
export type Flag = true;
export type Getter = (id: Id) => Resident;
export type Box<T> = { value: T };
export type Flags = { [Key in 'a' | 'b']: boolean };
export type NameOf = Resident['name'];
export type Tree = { value: number; child: Tree | null };
export type Common = { id: string; name: string } | { id: string; age: number };

export class Animal {
  constructor(protected readonly species: string) {}

  speak(): string {
    return this.species;
  }
}

export interface Named {
  name: string;
}

export class Dog extends Animal implements Named {
  name: string;

  constructor(species: string, name: string) {
    super(species);
    this.name = name;
  }
}

export enum Phase {
  Work = 'work',
  Rest = 'rest',
}

export interface Worker {
  work(hours: number): void;
}

export class Crew implements Worker {
  work(hours: number): void {
    void hours;
  }
}

export function rename(person: Resident, next: Id): Resident {
  person.name = next;
  return person;
}

export function local(person: Resident): void {
  const current: Resident = person;
  void current;
}

export function assertResident(value: unknown): Resident {
  return value as Resident;
}

export function makeDog(): Dog {
  return new Dog('dog', 'a');
}

export function callGetter(get: Getter, id: Id): Resident {
  return get(id);
}

export function temp(): { a: number } {
  return { a: 1 };
}

export function indirect(person: Resident): void {
  rename(person, 'a');
}
