/** The shop's database. Built once into a snapshot file; every world starts from that file. */

export const PRODUCTS = 240;
export const PAST_ORDER_LINES = 40_000;

export const ITEM_INDEX = "order_lines_item_idx";
export const CREATE_ITEM_INDEX = `CREATE INDEX ${ITEM_INDEX} ON order_lines (item_id) INCLUDE (qty)`;
export const DROP_ITEM_INDEX = `DROP INDEX ${ITEM_INDEX}`;

export const SCHEMA = `
CREATE TABLE products (
  id int PRIMARY KEY, name text NOT NULL, category int NOT NULL, price_cents int NOT NULL, stock int NOT NULL
);
CREATE INDEX products_category_idx ON products (category);
CREATE TABLE cart_items (
  id serial PRIMARY KEY, shopper int NOT NULL, item_id int NOT NULL, qty int NOT NULL
);
CREATE INDEX cart_items_shopper_idx ON cart_items (shopper);
CREATE TABLE orders (
  id serial PRIMARY KEY, shopper int NOT NULL, total_cents int NOT NULL, status text NOT NULL
);
CREATE TABLE order_lines (
  id serial PRIMARY KEY, order_id int NOT NULL, item_id int NOT NULL, qty int NOT NULL, detail text NOT NULL
);
${CREATE_ITEM_INDEX};
`;

/** Plain arithmetic instead of random(), so rebuilding the snapshot gives the same data. */
export const SEED = `
INSERT INTO products
  SELECT g, 'Item ' || g, g % 12, 300 + (g * 7919) % 9000, 1000000 FROM generate_series(1, ${PRODUCTS}) g;
INSERT INTO orders (shopper, total_cents, status)
  SELECT (g * 31) % 5000, 500 + (g * 7919) % 20000, 'paid' FROM generate_series(1, 4000) g;
INSERT INTO order_lines (order_id, item_id, qty, detail)
  SELECT 1 + g % 4000, 1 + (g * 7919) % ${PRODUCTS}, 1 + g % 3, repeat('packed and shipped ', 5)
  FROM generate_series(1, ${PAST_ORDER_LINES}) g;
`;

/** Kept apart because VACUUM cannot share a batch. It lets the index answer without the table. */
export const TIDY = ["VACUUM ANALYZE", "CHECKPOINT"];
