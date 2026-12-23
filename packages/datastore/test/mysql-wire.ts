/**
 * A small client of the protocol of MySQL and MariaDB, for the tests with a real server in CI only. The package does not ship it. It has the
 * shape and the value rules of a pool of `mysql2/promise`: a number goes as a double, a `JSON` cell comes back as its value, and a binary
 * text comes back as bytes. It connects as a user with no password.
 */

import { connect, type Socket } from "node:net";
import type { MysqlConnection, MysqlPool } from "../src/mysql/index.js";

/** The options of `mysqlPool`. */
export interface MysqlPoolOptions {
  /** The address of the server, for example `mysql://root@127.0.0.1:3306`. */
  readonly url: string;
  readonly database?: string;
}

/** The flags of the client: a long password, the count of the found rows, a long flag, a database, spaces, protocol 4.1, transactions, a long nonce and the plugins. */
const FLAGS = 0x1 | 0x2 | 0x4 | 0x8 | 0x100 | 0x200 | 0x2000 | 0x8000 | 0x80000;
/** The collation `utf8mb4_unicode_ci`, the default of `mysql2`. */
const COLLATION = 224;
/** The number of the character set of bytes. */
const BINARY = 63;

const COMMAND = { quit: 0x01, query: 0x03, prepare: 0x16, execute: 0x17, close: 0x19 } as const;
const OK = 0x00;
const END = 0xfe;
const FAULT = 0xff;

/** The types of a column that the client reads in a special way. The others are texts with a length. */
const TYPE = { tiny: 1, short: 2, long: 3, float: 4, double: 5, none: 6, longlong: 8, int24: 9, year: 13, json: 245, text: 253 } as const;
const BYTES: ReadonlyMap<number, (at: Buffer) => number> = new Map([
  [TYPE.tiny, (at: Buffer) => at.readInt8()],
  [TYPE.short, (at: Buffer) => at.readInt16LE()],
  [TYPE.year, (at: Buffer) => at.readInt16LE()],
  [TYPE.long, (at: Buffer) => at.readInt32LE()],
  [TYPE.int24, (at: Buffer) => at.readInt32LE()],
  [TYPE.longlong, (at: Buffer) => Number(at.readBigInt64LE())],
  [TYPE.float, (at: Buffer) => at.readFloatLE()],
  [TYPE.double, (at: Buffer) => at.readDoubleLE()],
]);
const SIZE: ReadonlyMap<number, number> = new Map([[TYPE.tiny, 1], [TYPE.short, 2], [TYPE.year, 2], [TYPE.long, 4], [TYPE.int24, 4], [TYPE.longlong, 8], [TYPE.float, 4], [TYPE.double, 8]]);

interface Column {
  readonly name: string;
  readonly type: number;
  readonly charset: number;
}

/** A reader of the parts of a packet. */
class Reader {
  readonly packet: Buffer;
  at: number;
  constructor(packet: Buffer, at = 0) {
    this.packet = packet;
    this.at = at;
  }
  take(size: number): Buffer {
    const part = this.packet.subarray(this.at, this.at + size);
    this.at += size;
    return part;
  }
  /** This method reads a number with its size in front. It gives nothing for the mark of an empty cell. */
  size(): number | undefined {
    const first = this.take(1)[0]!;
    if (first < 0xfb) return first;
    if (first === 0xfb) return undefined;
    return first === 0xfc ? this.take(2).readUInt16LE() : first === 0xfd ? this.take(3).readUIntLE(0, 3) : Number(this.take(8).readBigUInt64LE());
  }
  bytes(): Buffer | undefined {
    const size = this.size();
    return size === undefined ? undefined : this.take(size);
  }
  /** This method reads a text up to a zero byte. */
  line(): string {
    const end = this.packet.indexOf(0, this.at);
    const part = this.take((end === -1 ? this.packet.length : end) - this.at);
    this.at++;
    return part.toString();
  }
}

/** This function gives a cell that came as a text or as bytes. */
function textCell(bytes: Buffer, { type, charset }: Column): unknown {
  if (type === TYPE.json) return JSON.parse(bytes.toString()) as unknown;
  if (BYTES.has(type)) return Number(bytes.toString());
  // A decimal has the character set of bytes too, and it is a text.
  return charset === BINARY && type !== 246 && type !== 0 ? Buffer.from(bytes) : bytes.toString();
}

/** This function writes a text with its size in front. */
function sized(text: string): Buffer {
  const bytes = Buffer.from(text);
  if (bytes.length < 0xfb) return Buffer.concat([Buffer.from([bytes.length]), bytes]);
  const size = Buffer.alloc(9);
  size[0] = 0xfe;
  size.writeBigUInt64LE(BigInt(bytes.length), 1);
  return Buffer.concat([size, bytes]);
}

/** The names of the errors of a lock and of a server that stops. `mysql2` gives each error of the server its name in `code`. */
const NAMES: ReadonlyMap<number, string> = new Map([[1040, "ER_CON_COUNT_ERROR"], [1053, "ER_SERVER_SHUTDOWN"], [1205, "ER_LOCK_WAIT_TIMEOUT"], [1213, "ER_LOCK_DEADLOCK"]]);

/** This function gives the error of a packet with the fields of `mysql2`. */
function errorOf(packet: Buffer): Error {
  const [errno, sqlState, message] = [packet.readUInt16LE(1), packet.subarray(4, 9).toString(), packet.subarray(9).toString()];
  return Object.assign(new Error(message), { errno, sqlState, code: NAMES.get(errno) });
}

/** One connection with a server. */
class Wire {
  readonly #socket: Socket;
  readonly #packets: Buffer[] = [];
  #rest: Buffer = Buffer.alloc(0);
  #error: Error | undefined;
  #wake: () => void = () => undefined;
  /** The number of the next packet of a command. */
  #next = 0;

  constructor(socket: Socket) {
    this.#socket = socket;
    socket.setNoDelay(true);
    socket.on("data", (part) => {
      this.#rest = Buffer.concat([this.#rest, part]);
      while (this.#rest.length >= 4 && this.#rest.length >= 4 + this.#rest.readUIntLE(0, 3)) {
        const size = this.#rest.readUIntLE(0, 3);
        this.#next = this.#rest[3]! + 1;
        this.#packets.push(this.#rest.subarray(4, 4 + size));
        this.#rest = this.#rest.subarray(4 + size);
      }
      this.#wake();
    });
    const end = (error?: Error): void => {
      this.#error ??= error ?? Object.assign(new Error("Connection lost: The server closed the connection."), { code: "PROTOCOL_CONNECTION_LOST" });
      this.#wake();
    };
    socket.on("error", end);
    socket.on("close", () => end());
  }

  /** This method gives the next packet. */
  async #read(): Promise<Buffer> {
    while (this.#packets.length === 0) {
      if (this.#error !== undefined) throw this.#error;
      await new Promise<void>((resolve) => {
        this.#wake = resolve;
      });
    }
    return this.#packets.shift()!;
  }

  /** This method gives the next packet, and throws the error of the server. */
  async #answer(): Promise<Buffer> {
    const packet = await this.#read();
    if (packet[0] === FAULT) throw errorOf(packet);
    return packet;
  }

  #send(...parts: Buffer[]): void {
    const body = Buffer.concat(parts);
    if (body.length >= 0xffffff) throw new Error("A packet of the tests has at most 16 MB");
    const head = Buffer.alloc(4);
    head.writeUIntLE(body.length, 0, 3);
    head[3] = this.#next++;
    this.#socket.write(Buffer.concat([head, body]));
  }

  #command(command: number, ...parts: Buffer[]): void {
    this.#next = 0;
    this.#send(Buffer.from([command]), ...parts);
  }

  /** This method does the handshake for a user with no password. */
  async open(user: string, database: string): Promise<void> {
    const reader = new Reader(await this.#answer(), 1);
    // The version, the number of the connection, the nonce, the flags and the plugin of the server.
    reader.line();
    reader.take(4 + 8 + 1 + 2 + 1 + 2 + 2);
    const nonce = reader.take(1)[0]!;
    reader.take(10 + Math.max(13, nonce - 8));
    const plugin = reader.line();
    const head = Buffer.alloc(32);
    head.writeUInt32LE(FLAGS, 0);
    head.writeUInt32LE(0xffffff, 4);
    head[8] = COLLATION;
    this.#send(head, Buffer.from(`${user}\0\0${database}\0${plugin}\0`));
    // A different plugin asks again. The answer of a user with no password is empty.
    while ((await this.#answer())[0] === END) this.#send();
  }

  /** This method reads the definitions of some columns and the packet at their end. */
  async #columns(count: number): Promise<Column[]> {
    const columns: Column[] = [];
    for (let index = 0; index < count; index++) {
      const reader = new Reader(await this.#answer());
      for (let part = 0; part < 4; part++) reader.bytes();
      const name = reader.bytes()!.toString();
      reader.bytes();
      reader.take(1);
      columns.push({ name, charset: reader.take(2).readUInt16LE(), type: reader.take(5)[4]! });
    }
    if (count > 0) await this.#answer();
    return columns;
  }

  /** This method reads the result of a statement: the count of the changed rows, or the rows. */
  async #result(rowOf: (packet: Buffer, columns: readonly Column[]) => unknown[]): Promise<readonly [unknown, unknown]> {
    const first = new Reader(await this.#answer());
    if (first.packet[0] === OK) {
      first.take(1);
      return [{ affectedRows: first.size() }, undefined];
    }
    const columns = await this.#columns(first.size()!);
    const rows: unknown[] = [];
    for (;;) {
      const packet = await this.#answer();
      if (packet[0] === END && packet.length < 9) return [rows, columns];
      const cells = rowOf(packet, columns);
      rows.push(Object.fromEntries(columns.map(({ name }, index) => [name, cells[index]])));
    }
  }

  query(sql: string): Promise<readonly [unknown, unknown]> {
    this.#command(COMMAND.query, Buffer.from(sql));
    return this.#result((packet, columns) => {
      const reader = new Reader(packet);
      return columns.map((column) => {
        const bytes = reader.bytes();
        return bytes === undefined ? null : textCell(bytes, column);
      });
    });
  }

  async execute(sql: string, values: readonly (string | number | null)[]): Promise<readonly [unknown, unknown]> {
    this.#command(COMMAND.prepare, Buffer.from(sql));
    const prepared = await this.#answer();
    const id = prepared.subarray(1, 5);
    const marks = prepared.readUInt16LE(7);
    await this.#columns(marks);
    await this.#columns(prepared.readUInt16LE(5));
    try {
      if (marks !== values.length) throw new Error(`The statement has ${marks} marks and ${values.length} values`);
      const empty = Buffer.alloc((marks + 7) >> 3);
      const types = values.map((value, index) => {
        if (value === null) empty[index >> 3]! |= 1 << (index & 7);
        return value === null ? TYPE.none : typeof value === "number" ? TYPE.double : TYPE.text;
      });
      const parts = values.map((value) => {
        if (value === null) return Buffer.alloc(0);
        if (typeof value === "string") return sized(value);
        const bytes = Buffer.alloc(8);
        bytes.writeDoubleLE(value);
        return bytes;
      });
      this.#command(COMMAND.execute, id, Buffer.from([0, 1, 0, 0, 0]), ...(marks === 0 ? [] : [empty, Buffer.from([1]), Buffer.from(types.flatMap((type) => [type, 0])), ...parts]));
      return await this.#result((packet, columns) => {
        const reader = new Reader(packet, 1);
        const none = reader.take((columns.length + 9) >> 3);
        return columns.map((column, index) => {
          if ((none[(index + 2) >> 3]! & (1 << ((index + 2) & 7))) !== 0) return null;
          const size = SIZE.get(column.type);
          return size === undefined ? textCell(reader.bytes()!, column) : BYTES.get(column.type)!(reader.take(size));
        });
      });
    } finally {
      // The server gives no answer to it.
      this.#command(COMMAND.close, id);
    }
  }

  quit(): void {
    this.#command(COMMAND.quit);
    this.#socket.end();
  }

  destroy(): void {
    this.#socket.destroy();
  }
}

/** This function makes a pool. `end` closes each connection that is in the pool. */
export function mysqlPool({ url, database = "" }: MysqlPoolOptions): MysqlPool & { readonly end: () => void } {
  const { hostname, port, username } = new URL(url);
  const free: Wire[] = [];
  return {
    getConnection: async (): Promise<MysqlConnection> => {
      let wire = free.pop();
      if (wire === undefined) {
        wire = new Wire(connect({ host: hostname, port: Number(port) }));
        await wire.open(username, database);
      }
      const used = wire;
      return { query: (sql) => used.query(sql), execute: (sql, values) => used.execute(sql, values), release: () => void free.push(used), destroy: () => used.destroy() };
    },
    end: () => {
      for (const wire of free.splice(0)) wire.quit();
    },
  };
}
