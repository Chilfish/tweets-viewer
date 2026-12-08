import type { EnrichedTweet, EnrichedUser } from '@tweets-viewer/tweet-types'
import { createTweets, createUser } from '@tweets-viewer/database'
import { userId } from './common'
import { getDb } from './lib/db'
import { readJson } from './utils'

const { db } = getDb()

const { data: user } = await readJson<{ data: EnrichedUser }>(`user-${userId}.json`)
console.log(user)

const res = await createUser({ db, user })

console.log(res)

const tweets = await readJson<EnrichedTweet[]>(`data/${userId}/merged.json`)

await createTweets({ db, tweets, user })
