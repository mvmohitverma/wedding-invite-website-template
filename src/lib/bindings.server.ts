import {env} from 'cloudflare:workers';
import type {D1Database} from '@cloudflare/workers-types';
export type AppEnv={DB?:D1Database;WEDDING_ADMIN_KEY?:string;SHEETS_URL?:string;SHEETS_TOKEN?:string};
export function bindings():AppEnv{return env as unknown as AppEnv}
