import { rmSync } from 'node:fs'

import { MongoClient } from 'mongodb'

import { intDbName, intDbUrl, intMediaDir } from './intDb'

async function dropDb() {
  // Uploaded files outlive the database; stale names make Payload suffix filenames (preset-x-59.png).
  rmSync(intMediaDir, { force: true, recursive: true })
  const client = new MongoClient(intDbUrl)
  try {
    await client.connect()
    await client.db(intDbName).dropDatabase()
  } finally {
    await client.close()
  }
}

/** Starts every run from an empty database; Mongo has no schema, so there is nothing to migrate. */
export async function setup() {
  await dropDb()
}

export async function teardown() {
  await dropDb()
}
