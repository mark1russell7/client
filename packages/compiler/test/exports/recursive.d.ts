/**
 * The declarations of `recursive-unions.test.ts`: named unions that hold themselves, in the places where
 * TypeScript makes one flat union of them and of other members.
 */

/** A value that is a number. */
export interface Num {
  kind: "num";
  value: number;
}

/** A sum of terms. The last one is optional, so the type of the field is `Term | undefined`. */
export interface Sum {
  kind: "sum";
  left: Term;
  right?: Term;
}

/** A term that is a number or a sum. */
export type Term = Num | Sum;

/** A document with a term in it. */
export interface Paper {
  kind: "paper";
  body: Term | Note;
}

/** A note with a text. */
export interface Note {
  kind: "note";
  text: string;
}

/** A named union that does not hold itself. */
export type Leaf = Num | Note;

/** A node with a weight, or a node with children. The field that is only `undefined` tells the two apart. */
export type TreeNode = { id: string; weight: number; children?: undefined } | { id: string; children: TreeNode[]; weight?: never };

/** Gives the first node of a tree. */
export declare function firstNode(node: TreeNode): TreeNode;

/** Gives the count of the numbers of a term or of a paper. */
export declare function countNumbers(source: Paper | Term, limit?: Term): number;

/** Gives the first leaf of a term, or nothing. */
export declare function firstLeaf(term: Term): Leaf | undefined;

/** Gives the term of a paper, or nothing. */
export declare function termOf(paper: Paper): Term | undefined;
