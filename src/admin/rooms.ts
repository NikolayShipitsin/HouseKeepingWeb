import type { RoomInput } from './api.ts'

export function move<T>(list: T[], index: number, by: -1 | 1): T[] {
  const next = [...list]
  const [item] = next.splice(index, 1)
  if (item !== undefined) next.splice(index + by, 0, item)
  return next
}

const key = (name: string) => name.trim().toLowerCase()

/** Пункты уборки группируются по названию комнаты, поэтому две «Спальни» сервер не примет */
export function newRoomName(rooms: RoomInput[], typeName: string): string {
  const taken = new Set(rooms.map((room) => key(room.name)))
  if (!taken.has(key(typeName))) return typeName
  let number = 2
  while (taken.has(key(`${typeName} ${number}`))) number += 1
  return `${typeName} ${number}`
}

export const roomsValid = (rooms: RoomInput[]) =>
  rooms.every((room) => key(room.name)) && new Set(rooms.map((room) => key(room.name))).size === rooms.length
