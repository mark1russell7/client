/**
 * A schema that is built at its first use.
 *
 * A host loads many procedures and calls few of them. A zod schema is a tree of objects, and
 * a wrapped library builds one from the JSON Schema of each function. `lazySchema()` moves this
 * work from the load of the module to the first validation or the first description.
 *
 * The lazy form is a value and not a getter of the procedure. A registry, a namespace and a host
 * copy a procedure with `{ ...procedure }`, and a copy reads each getter. A copy of a lazy schema
 * builds nothing.
 */

/** The function that gives the built schema of each lazy schema. */
const builders = new WeakMap<object, () => object>();

/** This function tells if a value is a lazy schema. It is not a use of the schema, so it builds nothing. */
export function isLazySchema(schema: unknown): boolean {
  return typeof schema === "object" && schema !== null && builders.has(schema);
}

/**
 * This function gives the schema that a lazy schema stands for, and builds it when no use built it.
 * It gives each other value unchanged. Give the result to a library that uses the identity of a
 * schema: the metadata of zod (`describe`, `meta`) belong to the built object.
 */
export function builtSchema<S>(schema: S): S {
  const build = typeof schema === "object" && schema !== null ? builders.get(schema) : undefined;
  return build === undefined ? schema : (build() as S);
}

/**
 * This function gives a schema that calls `build` at its first use, one time. Each read of the
 * schema is a use: its validation, its JSON Schema, a method or a field. The registration of the
 * procedure and a copy of it are not.
 *
 * ```ts
 * defineProcedure({
 *   path: ["users", "get"],
 *   input: lazySchema(() => z.object({ id: z.string() })),
 *   output: lazySchema(() => userSchema()),
 * });
 * ```
 *
 * When `build` throws, the use throws the same error, and the next use calls `build` again.
 * A lazy schema is the whole input or the whole output of a procedure. Do not put it into another
 * schema, because its descriptions belong to the built schema.
 *
 * @param build - The function that makes the schema, for example a zod 4 schema.
 * @returns A schema with the type and the behavior of the built one.
 */
export function lazySchema<S extends object>(build: () => S): S {
  let built: S | undefined;
  const target = (): S => (built ??= build());
  // A method of the built schema gets the built schema as `this`, and it keeps one identity
  const methods = new Map<PropertyKey, { readonly from: unknown; readonly bound: unknown }>();
  const lazy = new Proxy({} as S, {
    get: (_, key) => {
      const real = target();
      const value = Reflect.get(real, key, real) as unknown;
      if (typeof value !== "function" || key === "constructor") return value;
      const known = methods.get(key);
      if (known?.from === value) return known.bound;
      const bound = (value as (...args: unknown[]) => unknown).bind(real) as unknown;
      methods.set(key, { from: value, bound });
      return bound;
    },
    has: (_, key) => Reflect.has(target(), key),
    ownKeys: () => Reflect.ownKeys(target()),
    getPrototypeOf: () => Reflect.getPrototypeOf(target()),
    getOwnPropertyDescriptor: (_, key) => {
      const own = Reflect.getOwnPropertyDescriptor(target(), key);
      // The proxy has an empty object behind it, so it can give only configurable properties
      return own && { ...own, configurable: true };
    },
    set: () => false,
    defineProperty: () => false,
    deleteProperty: () => false,
  });
  builders.set(lazy, target);
  return lazy;
}
