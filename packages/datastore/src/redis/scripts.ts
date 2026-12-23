/**
 * The scripts of the Redis adapter. A server does a script as one step, so a test of a version and its write are one step.
 * Each script has the key in `KEYS[1]` and the kind of its value in `ARGV[1]`.
 */

/**
 * The start of the scripts `READ` and `WRITE`: the function `current` gives the value of the key and its version. The version is a hash of the
 * value. A hash and a set have no order in the server, so the function sorts their parts first.
 */
const CURRENT = `
local reads = {
  string = {'GET'}, hash = {'HGETALL'}, list = {'LRANGE', '0', '-1'}, set = {'SMEMBERS'},
  zset = {'ZRANGE', '0', '-1', 'WITHSCORES'}, stream = {'XRANGE', '-', '+'}
}
local kind = ARGV[1]
local function current()
  local command = reads[kind]
  local value = redis.call(command[1], KEYS[1], unpack(command, 2))
  if not value or (kind ~= 'string' and #value == 0) then return false, '-' end
  if kind == 'string' then return value, redis.sha1hex(value) end
  local parts = value
  if kind == 'hash' or kind == 'set' then
    parts = {}
    local step = kind == 'hash' and 2 or 1
    for at = 1, #value, step do
      local part = {value[at]}
      if step == 2 then part[2] = value[at + 1] end
      parts[#parts + 1] = cjson.encode(part)
    end
    table.sort(parts)
  end
  return value, redis.sha1hex(cjson.encode(parts))
end
`;

/** This script gives the version and the value of the key, or nothing. */
export const READ: string = `${CURRENT}
local value, version = current()
if not value then return false end
return {version, value}
`;

/**
 * This script writes or removes the key, and gives 1 for a change, 0 for a remove of nothing and -1 for a conflict.
 *
 * - `ARGV[2]` is the expected version, `-` for no value, or an empty text for each one.
 * - `ARGV[3]` is the time limit in milliseconds, or an empty text.
 * - The other arguments are the commands that write the value. Each one has the count of its words, and then the words with no key. No command is a remove.
 */
export const WRITE: string = `${CURRENT}
local value, version = current()
if ARGV[2] ~= '' and ARGV[2] ~= version then return -1 end
if not ARGV[4] then return redis.call('DEL', KEYS[1]) end
if kind ~= 'string' then redis.call('DEL', KEYS[1]) end
local at = 4
while ARGV[at] do
  local count = tonumber(ARGV[at])
  redis.call(ARGV[at + 1], KEYS[1], unpack(ARGV, at + 2, at + count))
  at = at + count + 1
end
if ARGV[3] ~= '' then redis.call('PEXPIRE', KEYS[1], ARGV[3]) end
return 1
`;

/**
 * This script adds `ARGV[2]` to the number of the key, and gives the sum as a text. `ARGV[3]` is the time limit in
 * milliseconds, or an empty text. It gives nothing, and changes nothing, for a value that is not a number.
 */
export const ADD: string = `
local value = redis.call('GET', KEYS[1])
if value and not string.find(value, '^%-?%d+%.?%d*[eE]?[%+%-]?%d*$') then return false end
local sum = redis.call('INCRBYFLOAT', KEYS[1], ARGV[2])
if ARGV[3] ~= '' then redis.call('PEXPIRE', KEYS[1], ARGV[3]) else redis.call('PERSIST', KEYS[1]) end
return sum
`;
