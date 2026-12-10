/**
 * Learning Center lessons. All examples run against the in-browser SQLite
 * sample database (a fresh copy for every run), so they are safe to try.
 * `expected` is the result of the last statement in `exampleSql`; a unit test
 * executes every example and checks it matches.
 */

export interface LessonResult {
  columns: string[];
  rows: (string | number | null)[][];
}

export interface Lesson {
  slug: string;
  title: string;
  level: "Beginner" | "Intermediate";
  summary: string;
  explanation: string[];
  exampleSql: string;
  expected: LessonResult;
  exercise: {
    prompt: string;
    hint: string;
    solution: string;
  };
}

export const LESSONS: Lesson[] = [
  {
    slug: "introduction",
    title: "Introduction to SQL",
    level: "Beginner",
    summary: "What SQL is and how a query talks to a database.",
    explanation: [
      "SQL (Structured Query Language) is the language used to ask relational databases questions and to change the data they hold. A relational database stores data in tables: each table has named columns, and each row is one record.",
      "A query is a sentence made of clauses. The database reads it, decides how to find the data, and returns a result set, which is itself a small table. SQL describes what you want, not the step-by-step way to get it.",
      "The sample database in SQL Studio has six tables: users, employees, departments, products, orders and customers. The query below asks the database for a fixed value, which is the simplest possible query.",
    ],
    exampleSql: "SELECT 'Hello, SQL!' AS greeting, 6 * 7 AS answer;",
    expected: { columns: ["greeting", "answer"], rows: [["Hello, SQL!", 42]] },
    exercise: {
      prompt: "Write a query that returns the text 'SQL Studio' in a column called app_name.",
      hint: "Use SELECT with a string literal in single quotes and give it a name with AS.",
      solution: "SELECT 'SQL Studio' AS app_name;",
    },
  },
  {
    slug: "select",
    title: "SELECT",
    level: "Beginner",
    summary: "Read columns from a table.",
    explanation: [
      "SELECT chooses which columns to return and FROM names the table to read. Columns are separated by commas and come back in the order you list them.",
      "SELECT * returns every column. It is handy for exploring, but naming columns keeps results small and makes queries survive table changes.",
      "AS gives a column a different name in the result, which is useful for computed values.",
    ],
    exampleSql: "SELECT name, category, price\nFROM products\nORDER BY id\nLIMIT 3;",
    expected: {
      columns: ["name", "category", "price"],
      rows: [
        ["Mechanical Keyboard", "Accessories", 89],
        ["Wireless Mouse", "Accessories", 25.5],
        ["27-inch Monitor", "Displays", 249.99],
      ],
    },
    exercise: {
      prompt: "List the username and email of every user, in id order.",
      hint: "Select two columns from users and add ORDER BY id.",
      solution: "SELECT username, email FROM users ORDER BY id;",
    },
  },
  {
    slug: "where",
    title: "WHERE",
    level: "Beginner",
    summary: "Filter rows with conditions.",
    explanation: [
      "WHERE keeps only the rows for which a condition is true. Conditions compare values with =, <> (not equal), <, <=, > and >=.",
      "Combine conditions with AND (both must be true) and OR (either may be true). Use parentheses to make the order clear.",
      "Other useful tests are BETWEEN low AND high, IN (list), LIKE 'pattern%' for text patterns, and IS NULL for missing values. Never write = NULL: a comparison with NULL is never true.",
    ],
    exampleSql:
      "SELECT name, price\nFROM products\nWHERE category = 'Accessories' AND price < 50\nORDER BY price;",
    expected: {
      columns: ["name", "price"],
      rows: [
        ["Wireless Mouse", 25.5],
        ["USB-C Hub", 39.9],
      ],
    },
    exercise: {
      prompt:
        "Find the first_name and salary of employees who earn more than 3000, ordered by salary from highest to lowest.",
      hint: "Filter with WHERE salary > 3000 and sort with ORDER BY salary DESC.",
      solution:
        "SELECT first_name, salary FROM employees WHERE salary > 3000 ORDER BY salary DESC;",
    },
  },
  {
    slug: "order-by",
    title: "ORDER BY",
    level: "Beginner",
    summary: "Sort results.",
    explanation: [
      "Without ORDER BY a database may return rows in any order, even if it looks stable today. ORDER BY makes the order explicit.",
      "ASC sorts from smallest to largest (the default) and DESC from largest to smallest. List several columns to break ties: the second column is used only when the first is equal.",
      "LIMIT (in SQLite, PostgreSQL and MySQL) keeps only the first rows after sorting, which is how 'top N' queries are written.",
    ],
    exampleSql: "SELECT name, price\nFROM products\nORDER BY price DESC, name ASC\nLIMIT 3;",
    expected: {
      columns: ["name", "price"],
      rows: [
        ["27-inch Monitor", 249.99],
        ["Noise-Cancelling Headphones", 199],
        ["Mechanical Keyboard", 89],
      ],
    },
    exercise: {
      prompt: "Show the three most recently hired employees (first_name, hire_date).",
      hint: "Dates stored as YYYY-MM-DD text sort correctly. Sort descending and LIMIT 3.",
      solution: "SELECT first_name, hire_date FROM employees ORDER BY hire_date DESC LIMIT 3;",
    },
  },
  {
    slug: "group-by",
    title: "GROUP BY",
    level: "Intermediate",
    summary: "Summarise rows into groups.",
    explanation: [
      "GROUP BY collapses rows that share the same values into one row per group. Every selected column must either be in GROUP BY or be inside an aggregate function such as COUNT or SUM.",
      "HAVING filters groups after they are formed, while WHERE filters individual rows before grouping.",
    ],
    exampleSql:
      "SELECT category, COUNT(*) AS products, MAX(price) AS most_expensive\nFROM products\nGROUP BY category\nHAVING COUNT(*) > 1\nORDER BY category;",
    expected: {
      columns: ["category", "products", "most_expensive"],
      rows: [
        ["Accessories", 3, 89],
        ["Furniture", 2, 45],
      ],
    },
    exercise: {
      prompt:
        "Count the orders in each status. Return status and a column called total, sorted by status.",
      hint: "GROUP BY status and use COUNT(*) AS total.",
      solution: "SELECT status, COUNT(*) AS total FROM orders GROUP BY status ORDER BY status;",
    },
  },
  {
    slug: "join",
    title: "JOIN",
    level: "Intermediate",
    summary: "Combine rows from related tables.",
    explanation: [
      "Tables are linked by keys: orders.customer_id holds the id of a row in customers. A JOIN matches rows from two tables using a condition in ON.",
      "INNER JOIN (or just JOIN) keeps only rows that match on both sides. LEFT JOIN keeps every row from the left table and fills the right side with NULL when nothing matches. RIGHT JOIN is the mirror image, FULL OUTER JOIN keeps unmatched rows from both sides, and CROSS JOIN pairs every row with every row.",
      "Give tables short aliases (FROM orders AS o) and prefix columns with them so it is clear where each column comes from.",
    ],
    exampleSql:
      "SELECT e.first_name, d.name AS department\nFROM employees AS e\nLEFT JOIN departments AS d ON d.id = e.department_id\nWHERE e.id IN (1, 5, 11)\nORDER BY e.id;",
    expected: {
      columns: ["first_name", "department"],
      rows: [
        ["Dara", "Engineering"],
        ["Arun", "Sales"],
        ["Rina", null],
      ],
    },
    exercise: {
      prompt:
        "List each order id with the customer's name, for orders with status 'pending'. Sort by order id.",
      hint: "JOIN customers ON customers.id = orders.customer_id and filter on orders.status.",
      solution:
        "SELECT o.id, c.name FROM orders AS o JOIN customers AS c ON c.id = o.customer_id WHERE o.status = 'pending' ORDER BY o.id;",
    },
  },
  {
    slug: "subqueries",
    title: "Subqueries",
    level: "Intermediate",
    summary: "Use the result of one query inside another.",
    explanation: [
      "A subquery is a SELECT inside parentheses. It can produce a single value (compared with =, < and so on), a list (used with IN), or a table (used in FROM).",
      "EXISTS (subquery) is true when the subquery returns at least one row, and is often the clearest way to ask 'is there any related row?'.",
    ],
    exampleSql:
      "SELECT first_name, salary\nFROM employees\nWHERE salary > (SELECT AVG(salary) FROM employees)\nORDER BY salary DESC;",
    expected: {
      columns: ["first_name", "salary"],
      rows: [
        ["Dara", 4200],
        ["Arun", 4000],
        ["Mina", 3500],
        ["Vanna", 3100],
        ["Ken", 2800],
      ],
    },
    exercise: {
      prompt: "Find the names of customers who have at least one order, sorted by name.",
      hint: "Use WHERE EXISTS (SELECT 1 FROM orders WHERE orders.customer_id = customers.id).",
      solution:
        "SELECT name FROM customers WHERE EXISTS (SELECT 1 FROM orders WHERE orders.customer_id = customers.id) ORDER BY name;",
    },
  },
  {
    slug: "aggregate-functions",
    title: "Aggregate Functions",
    level: "Beginner",
    summary: "COUNT, SUM, AVG, MIN and MAX.",
    explanation: [
      "Aggregate functions turn many rows into one value: COUNT counts rows, SUM adds numbers, AVG averages them, and MIN and MAX find the smallest and largest values.",
      "COUNT(*) counts rows, while COUNT(column) counts only rows where that column is not NULL. Aggregates ignore NULL values.",
    ],
    exampleSql:
      "SELECT COUNT(*) AS employees,\n       COUNT(department_id) AS with_department,\n       MIN(salary) AS lowest,\n       MAX(salary) AS highest\nFROM employees;",
    expected: {
      columns: ["employees", "with_department", "lowest", "highest"],
      rows: [[11, 10, 900, 4200]],
    },
    exercise: {
      prompt: "Return the total number of items in stock across all products as total_stock.",
      hint: "SUM the stock column.",
      solution: "SELECT SUM(stock) AS total_stock FROM products;",
    },
  },
  {
    slug: "insert",
    title: "INSERT",
    level: "Beginner",
    summary: "Add new rows.",
    explanation: [
      "INSERT INTO table (columns) VALUES (values) adds a row. List the columns explicitly so the statement keeps working if the table gains new columns.",
      "Several rows can be inserted at once by separating value lists with commas. Columns you leave out receive their DEFAULT value, or NULL.",
      "Examples in the Learning Center run on a fresh copy of the sample database, so you can insert freely.",
    ],
    exampleSql:
      "INSERT INTO products (name, category, price, stock)\nVALUES ('Standing Desk', 'Furniture', 399.00, 5);\n\nSELECT name, category, price, stock\nFROM products\nWHERE name = 'Standing Desk';",
    expected: {
      columns: ["name", "category", "price", "stock"],
      rows: [["Standing Desk", "Furniture", 399, 5]],
    },
    exercise: {
      prompt:
        "Insert a department named 'Support' located in 'Siem Reap' with a budget of 80000, then select its name and location.",
      hint: "Write an INSERT followed by a SELECT ... WHERE name = 'Support'. Separate them with a semicolon.",
      solution:
        "INSERT INTO departments (name, location, budget) VALUES ('Support', 'Siem Reap', 80000);\nSELECT name, location FROM departments WHERE name = 'Support';",
    },
  },
  {
    slug: "update",
    title: "UPDATE",
    level: "Beginner",
    summary: "Change existing rows.",
    explanation: [
      "UPDATE table SET column = value WHERE condition changes the rows that match the condition. Several columns can be set at once, separated by commas.",
      "An UPDATE without WHERE changes every row in the table. Write the WHERE clause first, and check it with a SELECT before running the UPDATE.",
    ],
    exampleSql:
      "UPDATE products\nSET price = price * 0.9\nWHERE category = 'Furniture';\n\nSELECT name, price\nFROM products\nWHERE category = 'Furniture'\nORDER BY name;",
    expected: {
      columns: ["name", "price"],
      rows: [
        ["Desk Lamp", 28.8],
        ["Laptop Stand", 40.5],
      ],
    },
    exercise: {
      prompt:
        "Mark the user 'bnguyen' as active (is_active = 1), then select that user's username and is_active.",
      hint: "UPDATE users SET is_active = 1 WHERE username = 'bnguyen'; then SELECT it.",
      solution:
        "UPDATE users SET is_active = 1 WHERE username = 'bnguyen';\nSELECT username, is_active FROM users WHERE username = 'bnguyen';",
    },
  },
  {
    slug: "delete",
    title: "DELETE",
    level: "Beginner",
    summary: "Remove rows.",
    explanation: [
      "DELETE FROM table WHERE condition removes matching rows. Like UPDATE, leaving out WHERE affects every row.",
      "Foreign keys can block a delete: a customer that still has orders cannot be removed until those orders are handled, which protects the data from becoming inconsistent.",
    ],
    exampleSql:
      "DELETE FROM orders\nWHERE status = 'cancelled';\n\nSELECT COUNT(*) AS remaining_orders\nFROM orders;",
    expected: { columns: ["remaining_orders"], rows: [[11]] },
    exercise: {
      prompt: "Delete the users whose is_active is 0, then count the remaining users as remaining.",
      hint: "DELETE FROM users WHERE is_active = 0; then SELECT COUNT(*) AS remaining FROM users;",
      solution: "DELETE FROM users WHERE is_active = 0;\nSELECT COUNT(*) AS remaining FROM users;",
    },
  },
  {
    slug: "create-table",
    title: "CREATE TABLE",
    level: "Beginner",
    summary: "Define a new table.",
    explanation: [
      "CREATE TABLE names a table and lists its columns, each with a data type and optional constraints such as NOT NULL, DEFAULT, UNIQUE and CHECK.",
      "Data types differ between databases: PostgreSQL has VARCHAR and TIMESTAMP, SQL Server has NVARCHAR and DATETIME2, while SQLite stores values in just five storage classes. The SQL Generator shows the right syntax for each dialect.",
    ],
    exampleSql:
      "CREATE TABLE suppliers (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL,\n  country TEXT DEFAULT 'Cambodia'\n);\n\nINSERT INTO suppliers (name) VALUES ('Angkor Parts');\n\nSELECT id, name, country FROM suppliers;",
    expected: { columns: ["id", "name", "country"], rows: [[1, "Angkor Parts", "Cambodia"]] },
    exercise: {
      prompt:
        "Create a table tags with an INTEGER PRIMARY KEY id and a NOT NULL, UNIQUE label, insert the label 'sql', and select everything from it.",
      hint: "CREATE TABLE tags (id INTEGER PRIMARY KEY, label TEXT NOT NULL UNIQUE);",
      solution:
        "CREATE TABLE tags (id INTEGER PRIMARY KEY, label TEXT NOT NULL UNIQUE);\nINSERT INTO tags (label) VALUES ('sql');\nSELECT * FROM tags;",
    },
  },
  {
    slug: "primary-keys",
    title: "Primary Keys",
    level: "Beginner",
    summary: "Identify every row uniquely.",
    explanation: [
      "A primary key is a column (or set of columns) whose value is unique and never NULL. It is how other tables point to a row.",
      "Trying to insert a second row with an existing key fails with a constraint error. Try it: insert a product with id 1 in the exercise editor and read the error message.",
      "Surrogate keys (an auto-generated number) are common; natural keys (such as an ISBN) are also valid when they truly never change.",
    ],
    exampleSql:
      "SELECT name AS column_name, pk AS key_position\nFROM pragma_table_info('orders')\nWHERE pk > 0;",
    expected: { columns: ["column_name", "key_position"], rows: [["id", 1]] },
    exercise: {
      prompt:
        "Create a table country_codes whose primary key is a two-letter code column, insert ('KH', 'Cambodia'), and select it.",
      hint: "CREATE TABLE country_codes (code TEXT PRIMARY KEY, name TEXT NOT NULL);",
      solution:
        "CREATE TABLE country_codes (code TEXT PRIMARY KEY, name TEXT NOT NULL);\nINSERT INTO country_codes (code, name) VALUES ('KH', 'Cambodia');\nSELECT * FROM country_codes;",
    },
  },
  {
    slug: "foreign-keys",
    title: "Foreign Keys",
    level: "Intermediate",
    summary: "Keep relationships between tables valid.",
    explanation: [
      "A foreign key says that a column's values must exist in another table's key. orders.customer_id references customers.id, so an order cannot point to a customer that does not exist.",
      "ON DELETE actions decide what happens to child rows when the parent is deleted: NO ACTION/RESTRICT blocks the delete, CASCADE deletes the children too, and SET NULL clears the reference.",
      "SQLite only enforces foreign keys when PRAGMA foreign_keys is ON; the sample database turns it on.",
    ],
    exampleSql:
      'SELECT "table" AS parent_table, "from" AS child_column, "to" AS parent_column\nFROM pragma_foreign_key_list(\'orders\')\nORDER BY child_column;',
    expected: {
      columns: ["parent_table", "child_column", "parent_column"],
      rows: [
        ["customers", "customer_id", "id"],
        ["products", "product_id", "id"],
      ],
    },
    exercise: {
      prompt:
        "Try to insert an order for customer_id 999 (which does not exist). Then, instead, count the orders for customer 1 as orders.",
      hint: "The INSERT fails with a FOREIGN KEY constraint error. Run the counting query on its own: SELECT COUNT(*) AS orders FROM orders WHERE customer_id = 1;",
      solution: "SELECT COUNT(*) AS orders FROM orders WHERE customer_id = 1;",
    },
  },
  {
    slug: "indexes",
    title: "Indexes",
    level: "Intermediate",
    summary: "Speed up lookups.",
    explanation: [
      "An index is a separate, sorted structure that lets the database find rows by a column without scanning the whole table, much like the index at the back of a book.",
      "Indexes speed up WHERE, JOIN and ORDER BY on the indexed columns but slow down writes slightly and use storage. Primary keys and UNIQUE constraints get an index automatically.",
      "A pattern like LIKE '%text' with a leading wildcard usually cannot use a normal index.",
    ],
    exampleSql:
      "CREATE INDEX idx_products_category ON products (category);\n\nSELECT name\nFROM sqlite_schema\nWHERE type = 'index' AND tbl_name = 'products' AND sql IS NOT NULL;",
    expected: { columns: ["name"], rows: [["idx_products_category"]] },
    exercise: {
      prompt:
        "Create an index named idx_customers_country on customers(country), then list index names for the customers table that have SQL (sql IS NOT NULL).",
      hint: "Use CREATE INDEX, then query sqlite_schema like the example.",
      solution:
        "CREATE INDEX idx_customers_country ON customers (country);\nSELECT name FROM sqlite_schema WHERE type = 'index' AND tbl_name = 'customers' AND sql IS NOT NULL;",
    },
  },
  {
    slug: "transactions",
    title: "Transactions",
    level: "Intermediate",
    summary: "Group changes so they succeed or fail together.",
    explanation: [
      "A transaction groups several statements into one unit of work. BEGIN starts it, COMMIT makes all changes permanent, and ROLLBACK undoes everything since BEGIN.",
      "Transactions give the ACID guarantees: atomicity (all or nothing), consistency (constraints hold), isolation (others do not see half-finished work) and durability (committed data survives).",
      "The example moves stock between products, then rolls back, so the final SELECT shows the original values.",
    ],
    exampleSql:
      "BEGIN;\nUPDATE products SET stock = stock - 10 WHERE id = 1;\nUPDATE products SET stock = stock + 10 WHERE id = 7;\nROLLBACK;\n\nSELECT id, stock FROM products WHERE id IN (1, 7) ORDER BY id;",
    expected: {
      columns: ["id", "stock"],
      rows: [
        [1, 40],
        [7, 0],
      ],
    },
    exercise: {
      prompt:
        "In a transaction, set the stock of product 7 to 25 and COMMIT. Then select id and stock for product 7.",
      hint: "BEGIN; UPDATE ...; COMMIT; SELECT ...;",
      solution:
        "BEGIN;\nUPDATE products SET stock = 25 WHERE id = 7;\nCOMMIT;\nSELECT id, stock FROM products WHERE id = 7;",
    },
  },
  {
    slug: "normalization",
    title: "Database Normalization",
    level: "Intermediate",
    summary: "Organise tables to avoid duplicated data.",
    explanation: [
      "Normalization splits data into tables so each fact is stored once. First normal form (1NF) means every column holds a single value. Second normal form (2NF) means non-key columns depend on the whole key. Third normal form (3NF) means non-key columns depend only on the key, not on other non-key columns.",
      "In the sample database, department names live only in departments; employees store a department_id. Renaming a department is one UPDATE instead of many.",
      "A JOIN rebuilds the combined view when you need it. Denormalizing (copying data) can be a deliberate choice for reporting speed, but it must then be kept in sync.",
    ],
    exampleSql:
      "SELECT d.name AS department, d.location, COUNT(e.id) AS employees\nFROM departments AS d\nLEFT JOIN employees AS e ON e.department_id = d.id\nGROUP BY d.id, d.name, d.location\nORDER BY d.id;",
    expected: {
      columns: ["department", "location", "employees"],
      rows: [
        ["Engineering", "Phnom Penh", 4],
        ["Sales", "Singapore", 3],
        ["Marketing", "Bangkok", 2],
        ["Finance", "Phnom Penh", 1],
        ["Research", "Tokyo", 0],
      ],
    },
    exercise: {
      prompt:
        "Rename the department 'Research' to 'R&D' with a single UPDATE, then select all department names ordered by id.",
      hint: "Because the name is stored once, one UPDATE on departments is enough.",
      solution:
        "UPDATE departments SET name = 'R&D' WHERE name = 'Research';\nSELECT name FROM departments ORDER BY id;",
    },
  },
];

export function getLesson(slug: string): Lesson | undefined {
  return LESSONS.find((l) => l.slug === slug);
}
