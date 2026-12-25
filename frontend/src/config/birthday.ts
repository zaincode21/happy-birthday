import data from '../data/birthday.json'
import type { BirthdayConfig } from '../types/birthday'

/**
 * Everything personal about the page lives in `src/data/birthday.json`.
 * Edit that file to change the names, date, memories and letter copy.
 *
 * Photos live in /public/memories. Replace a file and keep its name, or
 * point `photo.src` in the JSON at a new one.
 */
export const birthday = data as BirthdayConfig
