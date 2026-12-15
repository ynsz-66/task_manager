import { Router } from 'express'
import mongoose from 'mongoose'
import { log, logError } from '../logger.ts'
import { CategoryModel, FALLBACK_CATEGORY } from '../models/category.ts'
import { FLAGS, placeTask, subtreeIds, TaskModel } from '../models/task.ts'

export const tasksRouter = Router()

// MongoDB has no foreign keys: check ourselves that the category exists.
async function categoryExists(value: unknown) {
  return mongoose.isValidObjectId(value) && (await CategoryModel.exists({ _id: value })) !== null
}

// ISO 8601 date and time with an explicit timezone (Z or ±HH:MM): without one, "09:00" would be read in the server's timezone.
const ISO_WITH_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/
const DUE_DATE_ERROR = 'dueDate must be an ISO 8601 date with a timezone (e.g. 2026-11-21T09:00:00+01:00) or null'

// undefined = not sent, null = no due date.
function isValidDueDate(value: unknown) {
  return value === undefined || value === null || (typeof value === 'string' && ISO_WITH_TZ.test(value) && !Number.isNaN(Date.parse(value)))
}

const FLAG_ERROR = `flag must be one of ${FLAGS.join(', ')}, or null`

// undefined = not sent, null = not flagged.
function isValidFlag(value: unknown) {
  return value === undefined || value === null || (FLAGS as readonly unknown[]).includes(value)
}

// get task
tasksRouter.get('/', async (_req, res) => {
  try {
    const tasks = await TaskModel.find().sort({ position: 1, createdAt: 1 })
    res.status(200).json(tasks)
  } catch (err) {
    logError(err)
    res.status(500).json({ error: 'internal error' })
  }
})

// create task
tasksRouter.post('/', async (req, res) => {
  const { title, category, parent, dueDate, flag } = req.body ?? {}

  if (typeof title !== 'string' || title.trim() === '') {
    res.status(400).json({ error: 'title is required' })
    return
  }
  if (parent !== undefined && parent !== null && !mongoose.isValidObjectId(parent)) {
    res.status(400).json({ error: 'invalid parent' })
    return
  }
  if (!isValidDueDate(dueDate)) {
    res.status(400).json({ error: DUE_DATE_ERROR })
    return
  }
  if (!isValidFlag(flag)) {
    res.status(400).json({ error: FLAG_ERROR })
    return
  }

  try {
    // A subtask always lives in its parent's category.
    if (parent !== undefined && parent !== null) {
      const parentTask = await TaskModel.findById(parent)
      if (!parentTask) {
        res.status(400).json({ error: 'invalid parent' })
        return
      }
      const fields = { category: parentTask.category, parent: parentTask._id }
      const task = await TaskModel.create({ title, dueDate, flag, ...fields })
      task.position = await placeTask(task, 0)
      log('INFO', 'created task')
      res.status(200).json(task)
      return
    }
    if (category !== undefined && !(await categoryExists(category))) {
      res.status(400).json({ error: 'invalid category' })
      return
    }
    const fallback = category === undefined ? await CategoryModel.findOne({ name: FALLBACK_CATEGORY }) : null
    if (category === undefined && !fallback) {
      res.status(500).json({ error: `fallback category ${FALLBACK_CATEGORY} not found` })
      return
    }
    const categoryId = category ?? fallback?._id
    const task = await TaskModel.create({ title, dueDate, flag, category: categoryId })
    task.position = await placeTask(task, 0)
    log('INFO', 'created task')
    res.status(200).json(task)
  } catch (err) {
    logError(err)
    res.status(500).json({ error: 'internal error' })
  }
})

// update task
tasksRouter.patch('/:id', async (req, res) => {
  const { id } = req.params
  const { title, category, done, parent, position, dueDate, flag } = req.body ?? {}

  if (!mongoose.isValidObjectId(id)) {
    res.status(400).json({ error: 'invalid id' })
    return
  }
  if ([title, category, done, parent, position, dueDate, flag].every((field) => field === undefined)) {
    res.status(400).json({ error: 'nothing to update (title, category, done, parent, position, dueDate or flag)' })
    return
  }
  if (position !== undefined && !(Number.isInteger(position) && position >= 0)) {
    res.status(400).json({ error: 'position must be a non-negative integer' })
    return
  }
  // parent: null detaches a subtask, a task id moves the task under that task.
  const attaching = parent !== undefined && parent !== null
  if (attaching && !mongoose.isValidObjectId(parent)) {
    res.status(400).json({ error: 'invalid parent' })
    return
  }
  if (title !== undefined && (typeof title !== 'string' || title.trim() === '')) {
    res.status(400).json({ error: 'title cannot be empty' })
    return
  }
  if (done !== undefined && typeof done !== 'boolean') {
    res.status(400).json({ error: 'done must be a boolean' })
    return
  }
  if (!isValidDueDate(dueDate)) {
    res.status(400).json({ error: DUE_DATE_ERROR })
    return
  }
  if (!isValidFlag(flag)) {
    res.status(400).json({ error: FLAG_ERROR })
    return
  }

  try {
    if (!attaching && category !== undefined && !(await categoryExists(category))) {
      res.status(400).json({ error: 'invalid category' })
      return
    }
    const current = await TaskModel.findById(id)
    if (!current) {
      res.status(404).json({ error: 'task not found' })
      return
    }
    if (category !== undefined && current.parent !== null && parent === undefined) {
      res.status(400).json({ error: 'a subtask follows its parent\'s category: send parent: null to detach it' })
      return
    }
    let changes = { title, category, done, parent }
    if (attaching) {
      const parentTask = await TaskModel.findById(parent)
      if (!parentTask) {
        res.status(400).json({ error: 'invalid parent' })
        return
      }
      // The subtree includes the task itself: this also refuses parent === id.
      if ((await subtreeIds({ _id: current._id })).some((x) => x.equals(parentTask._id))) {
        res.status(400).json({ error: 'a task cannot be moved under its own subtask' })
        return
      }
      // Like POST: the task takes its parent's category, and is checked if the parent is.
      changes = { title, category: parentTask.category, done: parentTask.done || done, parent: parentTask._id }
    }
    const now = new Date()
    const update = {
      ...changes,
      // A new due date gets its own reminder.
      ...(dueDate !== undefined && { dueDate, notifiedAt: null }),
      ...(flag !== undefined && { flag }),
      // doneAt is when the task got checked: kept if it already was, cleared when unchecked.
      ...(changes.done === true && !current.done && { doneAt: now }),
      ...(changes.done === false && { doneAt: null }),
    }
    const task = await TaskModel.findByIdAndUpdate(id, update, { returnDocument: 'after' })
    if (!task) {
      res.status(404).json({ error: 'task not found' })
      return
    }
    // Subtasks follow their parent's category, and are checked with it (unchecking leaves them as they are).
    const cascade = { ...(changes.category !== undefined && { category: task.category }), ...(changes.done === true && { done: true }) }
    if (Object.keys(cascade).length > 0) {
      const ids = await subtreeIds({ _id: task._id })
      await TaskModel.updateMany({ _id: { $in: ids } }, cascade)
      // Subtasks checked just now get doneAt; those checked earlier keep theirs.
      if (cascade.done) await TaskModel.updateMany({ _id: { $in: ids }, doneAt: null }, { doneAt: now })
    }
    // A task that changes list (parent or category) goes to its end, unless a position is sent.
    const moved = String(task.parent) !== String(current.parent) || String(task.category) !== String(current.category)
    if (position !== undefined || moved) task.position = await placeTask(task, position)
    log('INFO', 'updated task')
    res.status(200).json(task)
  } catch (err) {
    logError(err)
    res.status(500).json({ error: 'internal error' })
  }
})

// Most tasks one ids= request can delete (multi-selection on the board).
const MAX_BULK_IDS = 500

// delete all done tasks (done=true), or the listed tasks (ids=a,b,c); the filter is required: a bare DELETE must not wipe everything
tasksRouter.delete('/', async (req, res) => {
  const ids = typeof req.query.ids === 'string' ? req.query.ids.split(',') : null
  if (ids && (ids.length > MAX_BULK_IDS || !ids.every((id) => mongoose.isValidObjectId(id)))) {
    res.status(400).json({ error: `ids must be 1 to ${MAX_BULK_IDS} comma-separated task ids` })
    return
  }
  if (!ids && req.query.done !== 'true') {
    res.status(400).json({ error: 'only done=true or ids are supported' })
    return
  }

  try {
    // The listed tasks, or the done root tasks (a checked subtask stays under its not-done parent); with their subtree.
    const match = ids ? { _id: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } } : { done: true, parent: null }
    const subtree = await subtreeIds(match)
    const { deletedCount } = await TaskModel.deleteMany({ _id: { $in: subtree } })
    log('INFO', `deleted ${deletedCount} ${ids ? '' : 'done '}task(s)`)
    res.status(200).json({ deletedCount })
  } catch (err) {
    logError(err)
    res.status(500).json({ error: 'internal error' })
  }
})

// delete task
tasksRouter.delete('/:id', async (req, res) => {
  const { id } = req.params

  if (!mongoose.isValidObjectId(id)) {
    res.status(400).json({ error: 'invalid id' })
    return
  }

  try {
    const ids = await subtreeIds({ _id: new mongoose.Types.ObjectId(id) })
    if (ids.length === 0) {
      res.status(404).json({ error: 'task not found' })
      return
    }
    // The task and all its subtasks.
    await TaskModel.deleteMany({ _id: { $in: ids } })
    log('INFO', 'deleted task')
    res.status(204).end()
  } catch (err) {
    logError(err)
    res.status(500).json({ error: 'internal error' })
  }
})
