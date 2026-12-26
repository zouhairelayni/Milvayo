// /src/cloud/spark/publicationModel.cjs
'use strict';

const { sha256 } = require('js-sha256');
const S = require('../schema.cjs');
const { verifyBackup } = require('../recovery.cjs');
const { makeProject } = require('../../domain/model.cjs');
const { id } = require('./model.cjs');

const profile = 2;
const maximumRecords = 100;
const projectFields = ['name', 'code', 'description', 'version', 'color', 'importedAt'];
const taskFields = ['id', 'title', 'description', 'parentId', 'boardId', 'status', 'priority', 'owner',
  'position', 'start', 'due', 'progress', 'estimateHours', 'createdAt', 'updatedAt'];
const pick = (data, fields) => Object.fromEntries(fields.map(field => [field, data[field]]));
const digest = records => sha256(S.stable(records));

function decodeProject(projectId, rows) {
  const metadata = rows.find(row => row.key === 'settings')?.data;
  if (!metadata) throw Error('Shared project metadata is missing');
  const ofKind = kind => rows.filter(row => row.kind === kind).sort((a, b) => a.order - b.order).map(row => row.data);
  return makeProject({ id: projectId, ...metadata, boards: ofKind('board'), tasks: ofKind('task') });
}

function planPublication(backup) {
  verifyBackup(backup);
  if (backup.format !== 'milvayo.cloud.backup.v1' ||
      Object.keys(backup).some(key => !['format', 'schema', 'records', 'checksum'].includes(key)) || backup.records.some(row => row.deleted ||
      !['projects', 'boards', 'tasks', 'governance.wbs'].includes(row.kind) ||
      Object.keys(row).some(key => !['key', 'kind', 'projectId', 'boardId', 'id', 'order', 'data'].includes(key)))) {
    throw Error('This publication profile cannot preserve all source record families');
  }
  const project = S.unpack(backup.records).projects;
  if (project.length !== 1) throw Error('Select one project for shared publication');
  const source = project[0];
  const projectId = id(source.id);
  if (!/^[A-Z]{3}$/.test(source.budget.currency) || source.tasks.some(task => task.position > Number.MAX_SAFE_INTEGER)) {
    throw Error('This publication profile cannot preserve the currency or task position');
  }
  const rows = [{ key: 'settings', kind: 'settings', order: 0,
    data: { ...pick(source, projectFields), budget: source.budget } }];
  source.boards.forEach((board, order) => rows.push({
    key: 'board-' + id(board.id), kind: 'board', order, data: pick(board, ['id', 'name']),
  }));
  if (rows.length < 2 || rows[1].key !== 'board-board-default') throw Error('Publication requires the default main board');
  const tasks = new Map(source.tasks.map((task, order) => [task.id, { task, order }]));
  const emitted = new Set();
  function addTask(taskId) {
    if (emitted.has(taskId)) return;
    const { task, order } = tasks.get(taskId);
    if (task.parentId) addTask(task.parentId);
    rows.push({ key: 'task-' + id(task.id), kind: 'task', order, data: pick(task, taskFields) });
    emitted.add(taskId);
  }
  if (rows.length + tasks.size > maximumRecords) throw Error('This publication profile supports at most 100 records');
  for (const taskId of tasks.keys()) addTask(taskId);
  // Compare the original ordered canonical records as well as their decoded project.
  const decoded = decodeProject(projectId, rows);
  const rebuilt = S.pack({ projects: [decoded] });
  if (!S.equal(backup.records, rebuilt) ||
      !S.equal(source, decoded)) {
    throw Error('This publication profile would lose project fields or historical data');
  }
  return S.clone({ projectId, name: source.name, migrationId: digest(rows), rows });
}

module.exports = { profile, maximumRecords, digest, planPublication, decodeProject };
