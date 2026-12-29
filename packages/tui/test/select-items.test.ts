import assert from "node:assert/strict"
import { test } from "node:test"
import { createTestApp, Select } from "../src/index.ts"

interface Item {
  value: string
  label: string
}

// An items array with an index that holds no item, as a list an app is still filling leaves
// behind: the entry there is missing, so the keys have nothing to land on. An entry that holds
// nothing is the same, as the mouse handler reads it.
function withHole(entries: readonly (Item | null | undefined)[]): readonly Item[] {
  const items: (Item | null | undefined)[] = Array.from({ length: entries.length })
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]
    if (entry === undefined) {
      delete items[index]
    } else {
      items[index] = entry
    }
  }
  return items as readonly Item[]
}

test("a select moves past a hole in its items, and chooses the item after it", () => {
  const items = withHole([
    { value: "apple", label: "Apple" },
    undefined,
    { value: "cherry", label: "Cherry" },
  ])
  const changes: string[] = []
  const highlights: string[] = []
  const app = createTestApp({
    columns: 20,
    rows: 4,
    view: (frame) =>
      Select.Root(
        frame,
        {
          id: "fruit",
          items,
          defaultValue: "apple",
          defaultOpen: true,
          onValueChange: (value) => changes.push(value),
          onHighlight: (value) => highlights.push(value),
        },
        (root) => Select.Content(root, frame.rect),
      ),
  })
  assert.deepEqual(app.screen(), ["Apple ▴", "✓ Apple", "", "  Cherry"])
  app.press("down")
  assert.deepEqual(highlights, ["cherry"], "a hole is no item, so Down moves past it")
  app.press("enter")
  assert.deepEqual(changes, ["cherry"], "Enter chooses the item the keys moved to")
  assert.deepEqual(app.screen(), ["Cherry ▾", "", "", ""])
})

test("Home and End stop on an item, not on a hole at either end", () => {
  const highlights: string[] = []
  const app = createTestApp({
    columns: 20,
    rows: 4,
    view: (frame) =>
      Select.Root(
        frame,
        {
          id: "fruit",
          items: withHole([
            { value: "apple", label: "Apple" },
            { value: "banana", label: "Banana" },
            undefined,
          ]),
          defaultValue: "apple",
          defaultOpen: true,
          onHighlight: (value) => highlights.push(value),
        },
        (root) => Select.Content(root, frame.rect),
      ),
  })
  app.press("end")
  assert.deepEqual(highlights, ["banana"], "End stops at the last item, not the hole after it")
})

test("the keys read a hole before the current item without throwing", () => {
  const highlights: string[] = []
  const app = createTestApp({
    columns: 20,
    rows: 4,
    view: (frame) =>
      Select.Root(
        frame,
        {
          id: "fruit",
          items: withHole([
            undefined,
            { value: "banana", label: "Banana" },
            { value: "cherry", label: "Cherry" },
          ]),
          defaultValue: "cherry",
          defaultOpen: true,
          onHighlight: (value) => highlights.push(value),
        },
        (root) => Select.Content(root, frame.rect),
      ),
  })
  app.press("down")
  assert.deepEqual(highlights, ["banana"], "Down wraps to the item after the hole")
  app.press("home")
  assert.deepEqual(highlights, ["banana", "banana"], "Home stops at the first item, not the hole")
})

test("a select whose first entry is a hole opens on the first item it holds", () => {
  const changes: string[] = []
  const app = createTestApp({
    columns: 20,
    rows: 4,
    view: (frame) =>
      Select.Root(
        frame,
        {
          id: "fruit",
          items: withHole([
            undefined,
            { value: "apple", label: "Apple" },
            { value: "cherry", label: "Cherry" },
          ]),
          defaultOpen: true,
          onValueChange: (value) => changes.push(value),
        },
        (root) => Select.Content(root, frame.rect),
      ),
  })
  assert.deepEqual(app.screen(), [" ▴", "", "  Apple", "  Cherry"], "no mark on the hole")
  app.press("enter")
  assert.deepEqual(changes, ["apple"], "Enter chooses the first item the items hold")
})

test("a hole with nothing chosen draws no chosen mark", () => {
  const app = createTestApp({
    columns: 20,
    rows: 4,
    view: (frame) =>
      Select.Root(
        frame,
        {
          id: "fruit",
          items: withHole([
            { value: "apple", label: "Apple" },
            undefined,
            { value: "cherry", label: "Cherry" },
          ]),
          defaultOpen: true,
        },
        (root) => Select.Content(root, frame.rect),
      ),
  })
  assert.deepEqual(app.screen(), [" ▴", "  Apple", "", "  Cherry"])
})

test("an entry that holds no item is a hole, as the mouse handler reads it", () => {
  const highlights: string[] = []
  const app = createTestApp({
    columns: 20,
    rows: 4,
    view: (frame) =>
      Select.Root(
        frame,
        {
          id: "fruit",
          items: withHole([
            { value: "apple", label: "Apple" },
            null,
            { value: "cherry", label: "Cherry" },
          ]),
          defaultValue: "apple",
          defaultOpen: true,
          onHighlight: (value) => highlights.push(value),
        },
        (root) => Select.Content(root, frame.rect),
      ),
  })
  assert.deepEqual(app.screen(), ["Apple ▴", "✓ Apple", "", "  Cherry"])
  app.press("down")
  assert.deepEqual(highlights, ["cherry"], "Down moves past an entry that holds nothing")
})

test("drawing an open select reads the items a few times, not once per row", () => {
  const list = Array.from({ length: 2000 }, (_, index) => ({
    value: `item-${index}`,
    label: `Item ${index}`,
  }))
  let reads = 0
  const items = new Proxy(list, {
    get(target, key, receiver) {
      if (typeof key === "string" && /^[0-9]+$/.test(key)) {
        reads++
      }
      return Reflect.get(target, key, receiver)
    },
  })
  const app = createTestApp({
    columns: 24,
    rows: 4,
    view: (frame) =>
      Select.Root(
        frame,
        { id: "fruit", items, defaultValue: "item-1999", defaultOpen: true },
        (root) => Select.Content(root, frame.rect),
      ),
  })
  app.screen()
  reads = 0
  app.frame.redraw()
  app.settle()
  assert.ok(reads <= 2000 * 4, `one frame read the items ${reads} times`)
})
