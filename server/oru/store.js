import { db, getSiteState, saveSiteState, log } from '../db.js';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export function parse(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success)
    fail(
      400,
      'Check ' + (result.error.issues[0]?.path.join(' ') || 'the submitted fields') + ' and try again.',
    );
  return result.data;
}
const short = z.string().trim().max(160).default('');
const date = z.union([z.iso.date(), z.literal('')]).default('');
const projectId = short;
const description = z.string().max(40000).default('');
const count = z.number().int().min(0).max(1e10).default(0);
const schema = (fields) => z.object({ title: z.string().trim().min(1).max(160), ...fields });
export const metadata = { category: short, projectId };
export const schemas = new Map(
  Object.entries({
    task: schema({
      projectId,
      dueDate: date,
      notes: z.string().max(1200).default(''),
      priority: z.enum(['Low', 'Normal', 'High', 'Urgent']).default('Normal'),
      status: z.enum(['To do', 'In progress', 'Done']).default('To do'),
    }),
    note: schema({
      ...metadata,
      description,
      tags: short,
      pinned: z.boolean().default(false),
      url: z.union([z.url({ protocol: /^https?$/ }).max(2048), z.literal('')]).default(''),
      verified: z.boolean().default(false),
    }),
    project: schema({
      description,
      dueDate: date,
      milestones: z.string().max(3000).default(''),
      status: z.enum(['Planned', 'Active', 'Paused', 'Complete']).default('Planned'),
    }),
    file: z.object(metadata),
    thread: schema({
      studio: z.enum(['ai', 'coding', 'research', 'marketing', 'growth']).default('ai'),
    }),
    campaign: schema({
      description,
      channel: short,
      audience: short,
      dueDate: date,
      visits: count,
      conversions: count,
      status: z.enum(['Draft', 'Planned', 'Active', 'Finished']).default('Draft'),
    }).refine((v) => v.conversions <= v.visits, { path: ['conversions'] }),
    experiment: schema({
      description,
      dueDate: date,
      channel: short,
      status: z.enum(['Planned', 'Running', 'Concluded']).default('Planned'),
    }),
    workflow: schema({
      trigger: z.enum(['Manual', 'Task completed', 'Note created', 'Project created', 'File uploaded']),
      action: z.enum(['Notify', 'Create task', 'Create note']),
      detail: z.string().trim().min(1).max(160),
      enabled: z.boolean(),
      approval: z.boolean(),
    }),
    policy: z.object({
      mode: z.enum(['Assisted', 'Controlled Autopilot', 'Advanced Autopilot']),
      limit: z.number().int().min(1).max(20),
      threshold: z.number().positive().max(100),
      allowTasks: z.boolean(),
      allowNotes: z.boolean(),
    }),
  }),
);
export const atomic = (fn) => db.transaction(fn);
export function record(row) {
  return row && { ...JSON.parse(row.body), id: row.id, type: row.type, updated: row.updated };
}
export async function list(type) {
  return await (
    await db.prepare('SELECT * FROM records WHERE type=? ORDER BY updated DESC').all(type)
  ).map(record);
}
export async function find(type, id) {
  const item =
    type === 'task'
      ? (await getSiteState()).todoTasks.find((x) => x.id === id)
      : record(await db.prepare('SELECT * FROM records WHERE type=? AND id=?').get(type, id));
  if (!item) fail(404, 'Item no longer exists.');
  return item;
}
export async function put(type, fields, id = randomUUID()) {
  const updated = new Date().toISOString();
  if (fields.projectId) await find('project', fields.projectId);
  if (type === 'task') {
    const state = await getSiteState(),
      prior = state.todoTasks.find((t) => t.id === id);
    const done = fields.status === 'Done';
    const task = {
      category: 'Personal',
      createdAt: updated,
      ...prior,
      ...fields,
      id,
      done,
      updated,
      completedAt: done ? prior?.completedAt || updated : null,
    };
    state.todoTasks = [task, ...state.todoTasks.filter((t) => t.id !== id)];
    await saveSiteState({ ...state, revision: state.revision + 1 });
  } else {
    await db
      .prepare(
        'INSERT INTO records VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,updated=excluded.updated',
      )
      .run(id, type, JSON.stringify(fields), updated);
  }
  return id;
}
export async function remove(type, id) {
  const item = await find(type, id);
  if (
    type === 'project' &&
    [...(await list('note')), ...(await list('file')), ...(await getSiteState()).todoTasks].some(
      (t) => t.projectId === id,
    )
  )
    fail(409, 'Move or unlink the related tasks, files and notes first.');
  if (type === 'task') {
    const state = await getSiteState();
    await saveSiteState({
      ...state,
      revision: state.revision + 1,
      todoTasks: state.todoTasks.filter((t) => t.id !== id),
    });
  } else await db.prepare('DELETE FROM records WHERE id=?').run(id);
  await log('Deleted ' + type);
  return item;
}
