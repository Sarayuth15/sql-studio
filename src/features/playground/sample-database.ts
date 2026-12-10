/**
 * Seed script for the in-browser SQLite sample database used by the Playground,
 * the SQL Editor's Run button and the Learning Center. All data is fictional.
 */
export const SAMPLE_DATABASE_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE departments (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  location TEXT NOT NULL,
  budget REAL NOT NULL CHECK (budget >= 0)
);

CREATE TABLE employees (
  id INTEGER PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  department_id INTEGER REFERENCES departments (id),
  manager_id INTEGER REFERENCES employees (id),
  job_title TEXT NOT NULL,
  salary REAL NOT NULL CHECK (salary > 0),
  hire_date TEXT NOT NULL
);

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'editor', 'member')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL,
  country TEXT NOT NULL,
  signup_date TEXT NOT NULL
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price REAL NOT NULL CHECK (price >= 0),
  stock INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  product_id INTEGER NOT NULL REFERENCES products (id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  order_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'shipped', 'delivered', 'cancelled'))
);

CREATE INDEX idx_employees_department ON employees (department_id);
CREATE INDEX idx_orders_customer ON orders (customer_id);
CREATE INDEX idx_orders_product ON orders (product_id);

INSERT INTO departments (id, name, location, budget) VALUES
  (1, 'Engineering', 'Phnom Penh', 500000),
  (2, 'Sales', 'Singapore', 300000),
  (3, 'Marketing', 'Bangkok', 200000),
  (4, 'Finance', 'Phnom Penh', 150000),
  (5, 'Research', 'Tokyo', 250000);

INSERT INTO employees (id, first_name, last_name, email, department_id, manager_id, job_title, salary, hire_date) VALUES
  (1, 'Dara', 'Sok', 'dara.sok@example.com', 1, NULL, 'Engineering Manager', 4200, '2018-03-12'),
  (2, 'Mina', 'Chan', 'mina.chan@example.com', 1, 1, 'Senior Developer', 3500, '2019-07-01'),
  (3, 'Leo', 'Park', 'leo.park@example.com', 1, 1, 'Developer', 2600, '2021-02-15'),
  (4, 'Sophea', 'Kim', 'sophea.kim@example.com', 1, 1, 'QA Engineer', 2200, '2022-09-05'),
  (5, 'Arun', 'Patel', 'arun.patel@example.com', 2, NULL, 'Sales Director', 4000, '2017-11-20'),
  (6, 'Nora', 'Lim', 'nora.lim@example.com', 2, 5, 'Account Executive', 2400, '2020-04-18'),
  (7, 'Tom', 'Reyes', 'tom.reyes@example.com', 2, 5, 'Account Executive', 2300, '2023-01-09'),
  (8, 'Vanna', 'Heng', 'vanna.heng@example.com', 3, NULL, 'Marketing Lead', 3100, '2019-05-27'),
  (9, 'Ivy', 'Tan', 'ivy.tan@example.com', 3, 8, 'Content Writer', 1900, '2022-03-14'),
  (10, 'Ken', 'Mori', 'ken.mori@example.com', 4, NULL, 'Accountant', 2800, '2020-08-03'),
  (11, 'Rina', 'Sato', 'rina.sato@example.com', NULL, NULL, 'Intern', 900, '2024-06-01');

INSERT INTO users (id, username, email, full_name, role, is_active, created_at) VALUES
  (1, 'admin', 'admin@example.com', 'Site Administrator', 'admin', 1, '2023-01-01'),
  (2, 'jdoe', 'jdoe@example.com', 'Jordan Doe', 'editor', 1, '2023-02-11'),
  (3, 'achan', 'achan@example.com', 'Alex Chan', 'member', 1, '2023-03-05'),
  (4, 'bnguyen', 'bnguyen@example.com', 'Bao Nguyen', 'member', 0, '2023-04-22'),
  (5, 'csok', 'csok@example.com', 'Chenda Sok', 'editor', 1, '2023-06-30'),
  (6, 'dlee', 'dlee@example.com', 'Dana Lee', 'member', 1, '2024-01-15'),
  (7, 'emartin', 'emartin@example.com', 'Eli Martin', 'member', 0, '2024-02-02'),
  (8, 'fkhan', 'fkhan@example.com', 'Farah Khan', 'member', 1, '2024-05-19');

INSERT INTO customers (id, name, email, city, country, signup_date) VALUES
  (1, 'Bopha Ly', 'bopha.ly@example.com', 'Phnom Penh', 'Cambodia', '2023-01-15'),
  (2, 'Chris Wong', 'chris.wong@example.com', 'Singapore', 'Singapore', '2023-02-20'),
  (3, 'Anan Suk', 'anan.suk@example.com', 'Bangkok', 'Thailand', '2023-03-08'),
  (4, 'Maria Santos', 'maria.santos@example.com', 'Manila', 'Philippines', '2023-05-11'),
  (5, 'Kenji Ito', 'kenji.ito@example.com', 'Osaka', 'Japan', '2023-07-02'),
  (6, 'Sreyneang Phal', 'sreyneang.phal@example.com', 'Siem Reap', 'Cambodia', '2023-09-17'),
  (7, 'Linh Tran', 'linh.tran@example.com', 'Hanoi', 'Vietnam', '2024-01-05'),
  (8, 'Omar Aziz', 'omar.aziz@example.com', 'Kuala Lumpur', 'Malaysia', '2024-03-22');

INSERT INTO products (id, name, category, price, stock) VALUES
  (1, 'Mechanical Keyboard', 'Accessories', 89.00, 40),
  (2, 'Wireless Mouse', 'Accessories', 25.50, 120),
  (3, '27-inch Monitor', 'Displays', 249.99, 15),
  (4, 'USB-C Hub', 'Accessories', 39.90, 60),
  (5, 'Laptop Stand', 'Furniture', 45.00, 35),
  (6, 'Noise-Cancelling Headphones', 'Audio', 199.00, 22),
  (7, 'Webcam HD', 'Video', 59.00, 0),
  (8, 'Desk Lamp', 'Furniture', 32.00, 50);

INSERT INTO orders (id, customer_id, product_id, quantity, order_date, status) VALUES
  (1, 1, 1, 1, '2024-01-10', 'delivered'),
  (2, 1, 2, 2, '2024-01-10', 'delivered'),
  (3, 2, 3, 1, '2024-02-03', 'delivered'),
  (4, 3, 6, 1, '2024-02-14', 'shipped'),
  (5, 4, 4, 3, '2024-03-01', 'delivered'),
  (6, 5, 3, 2, '2024-03-18', 'cancelled'),
  (7, 2, 5, 1, '2024-04-07', 'delivered'),
  (8, 6, 2, 1, '2024-04-21', 'pending'),
  (9, 1, 6, 1, '2024-05-02', 'shipped'),
  (10, 7, 8, 2, '2024-05-15', 'pending'),
  (11, 3, 1, 1, '2024-06-09', 'delivered'),
  (12, 5, 4, 1, '2024-06-20', 'delivered');
`;

export const SAMPLE_TABLES = [
  "users",
  "employees",
  "departments",
  "products",
  "orders",
  "customers",
] as const;

export const SAMPLE_QUERIES: { title: string; sql: string }[] = [
  {
    title: "All products",
    sql: "SELECT id, name, category, price, stock\nFROM products\nORDER BY price DESC;",
  },
  {
    title: "Employees with departments",
    sql: "SELECT e.first_name, e.last_name, e.job_title, d.name AS department\nFROM employees AS e\nLEFT JOIN departments AS d ON d.id = e.department_id\nORDER BY d.name, e.last_name;",
  },
  {
    title: "Revenue per customer",
    sql: "SELECT c.name, COUNT(o.id) AS orders, ROUND(SUM(o.quantity * p.price), 2) AS revenue\nFROM customers AS c\nJOIN orders AS o ON o.customer_id = c.id\nJOIN products AS p ON p.id = o.product_id\nWHERE o.status <> 'cancelled'\nGROUP BY c.id, c.name\nORDER BY revenue DESC;",
  },
  {
    title: "Average salary by department",
    sql: "SELECT d.name, COUNT(*) AS employees, ROUND(AVG(e.salary), 2) AS avg_salary\nFROM departments AS d\nJOIN employees AS e ON e.department_id = d.id\nGROUP BY d.name\nHAVING COUNT(*) > 1\nORDER BY avg_salary DESC;",
  },
  {
    title: "Inactive users",
    sql: "SELECT username, email, created_at\nFROM users\nWHERE is_active = 0;",
  },
  {
    title: "Out-of-stock products",
    sql: "SELECT name, category\nFROM products\nWHERE stock = 0;",
  },
];
