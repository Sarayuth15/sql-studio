import type {
  ReferentialAction,
  SchemaColumn,
  SchemaProject,
  SchemaTable,
} from "@/schemas/schema-project";

/**
 * Example projects. Each has a schema (usable in the Schema Designer), sample
 * INSERT statements, example SELECT queries and JOIN examples. Types are chosen
 * to be portable, and the data/queries run on the in-browser SQLite engine.
 */

interface ColumnSpec {
  name: string;
  type: string;
  length?: string;
  pk?: boolean;
  ai?: boolean;
  notNull?: boolean;
  unique?: boolean;
  default?: { kind: "literal" | "expression"; value: string };
}

interface TableSpec {
  name: string;
  columns: ColumnSpec[];
  indexes?: { name: string; columns: string[]; unique?: boolean }[];
  checks?: { name: string; expression: string }[];
}

interface RelationshipSpec {
  name: string;
  from: string; // table.column
  to: string; // table.column
  onDelete?: ReferentialAction;
}

export interface SampleProject {
  id: string;
  title: string;
  description: string;
  project: SchemaProject;
  insertSql: string;
  selectExamples: { title: string; sql: string }[];
  joinExamples: { title: string; sql: string }[];
}

function buildProject(
  id: string,
  name: string,
  tables: TableSpec[],
  relationships: RelationshipSpec[],
): SchemaProject {
  const tableId = (t: string) => `${id}:${t}`;
  const columnId = (t: string, c: string) => `${id}:${t}.${c}`;
  const built: SchemaTable[] = tables.map((t, index) => ({
    id: tableId(t.name),
    name: t.name,
    position: { x: (index % 3) * 300, y: Math.floor(index / 3) * 260 },
    columns: t.columns.map((c): SchemaColumn => ({
      id: columnId(t.name, c.name),
      name: c.name,
      type: c.type,
      length: c.length ?? "",
      nullable: !(c.notNull || c.pk),
      primaryKey: Boolean(c.pk),
      unique: Boolean(c.unique),
      autoIncrement: Boolean(c.ai),
      default: c.default ?? { kind: "none", value: "" },
    })),
    indexes: (t.indexes ?? []).map((ix) => ({
      id: `${id}:${t.name}:ix:${ix.name}`,
      name: ix.name,
      unique: Boolean(ix.unique),
      columns: ix.columns.map((c) => columnId(t.name, c)),
    })),
    checks: (t.checks ?? []).map((ch) => ({ id: `${id}:${t.name}:ck:${ch.name}`, ...ch })),
    uniques: [],
  }));
  return {
    id,
    name,
    dialect: "postgresql",
    createdAt: 0,
    updatedAt: 0,
    tables: built,
    relationships: relationships.map((r) => {
      const [fromTable, fromColumn] = r.from.split(".");
      const [toTable, toColumn] = r.to.split(".");
      return {
        id: `${id}:rel:${r.name}`,
        name: r.name,
        fromTable: tableId(fromTable),
        fromColumn: columnId(fromTable, fromColumn),
        toTable: tableId(toTable),
        toColumn: columnId(toTable, toColumn),
        onDelete: r.onDelete ?? "NO ACTION",
        onUpdate: "NO ACTION",
      };
    }),
  };
}

const id = (name = "id"): ColumnSpec => ({ name, type: "INTEGER", pk: true, ai: true });
const fk = (name: string, notNull = true): ColumnSpec => ({ name, type: "INTEGER", notNull });
const text = (name: string, length = "100", notNull = true, unique = false): ColumnSpec => ({
  name,
  type: "VARCHAR",
  length,
  notNull,
  unique,
});
const date = (name: string, notNull = true): ColumnSpec => ({ name, type: "DATE", notNull });
const money = (name: string): ColumnSpec => ({
  name,
  type: "DECIMAL",
  length: "10,2",
  notNull: true,
});

export const SAMPLE_PROJECTS: SampleProject[] = [
  {
    id: "employee-management",
    title: "Employee Management Database",
    description: "Departments, employees with managers, projects and project assignments.",
    project: buildProject(
      "employee-management",
      "Employee Management",
      [
        {
          name: "departments",
          columns: [id(), text("name", "80", true, true), text("location", "80")],
        },
        {
          name: "employees",
          columns: [
            id(),
            text("first_name", "50"),
            text("last_name", "50"),
            text("email", "120", true, true),
            date("hire_date"),
            money("salary"),
            fk("department_id", false),
            fk("manager_id", false),
          ],
          indexes: [{ name: "idx_employees_department", columns: ["department_id"] }],
          checks: [{ name: "ck_employees_salary", expression: "salary > 0" }],
        },
        {
          name: "projects",
          columns: [
            id(),
            text("name", "100"),
            fk("department_id"),
            date("start_date"),
            money("budget"),
          ],
        },
        {
          name: "employee_projects",
          columns: [
            { name: "employee_id", type: "INTEGER", pk: true },
            { name: "project_id", type: "INTEGER", pk: true },
            text("role", "50"),
          ],
        },
      ],
      [
        {
          name: "fk_employees_department",
          from: "employees.department_id",
          to: "departments.id",
          onDelete: "SET NULL",
        },
        {
          name: "fk_employees_manager",
          from: "employees.manager_id",
          to: "employees.id",
          onDelete: "SET NULL",
        },
        { name: "fk_projects_department", from: "projects.department_id", to: "departments.id" },
        {
          name: "fk_assignments_employee",
          from: "employee_projects.employee_id",
          to: "employees.id",
          onDelete: "CASCADE",
        },
        {
          name: "fk_assignments_project",
          from: "employee_projects.project_id",
          to: "projects.id",
          onDelete: "CASCADE",
        },
      ],
    ),
    insertSql: `INSERT INTO departments (id, name, location) VALUES
  (1, 'Engineering', 'Phnom Penh'),
  (2, 'Sales', 'Singapore'),
  (3, 'Human Resources', 'Phnom Penh');

INSERT INTO employees (id, first_name, last_name, email, hire_date, salary, department_id, manager_id) VALUES
  (1, 'Sokha', 'Chea', 'sokha.chea@example.com', '2019-01-07', 4500.00, 1, NULL),
  (2, 'Lina', 'Ng', 'lina.ng@example.com', '2020-06-15', 3200.00, 1, 1),
  (3, 'Ravi', 'Kumar', 'ravi.kumar@example.com', '2022-03-01', 2700.00, 1, 1),
  (4, 'Mei', 'Ong', 'mei.ong@example.com', '2018-09-10', 4100.00, 2, NULL),
  (5, 'Piseth', 'Rath', 'piseth.rath@example.com', '2023-02-20', 2300.00, 2, 4),
  (6, 'Ana', 'Cruz', 'ana.cruz@example.com', '2021-11-03', 2900.00, 3, NULL);

INSERT INTO projects (id, name, department_id, start_date, budget) VALUES
  (1, 'Customer Portal', 1, '2024-01-15', 80000.00),
  (2, 'Mobile App', 1, '2024-04-01', 120000.00),
  (3, 'Regional Expansion', 2, '2024-02-10', 50000.00);

INSERT INTO employee_projects (employee_id, project_id, role) VALUES
  (1, 1, 'Lead'),
  (2, 1, 'Developer'),
  (3, 2, 'Developer'),
  (2, 2, 'Reviewer'),
  (4, 3, 'Lead'),
  (5, 3, 'Analyst');
`,
    selectExamples: [
      {
        title: "Employees hired after 2020",
        sql: "SELECT first_name, last_name, hire_date\nFROM employees\nWHERE hire_date >= '2021-01-01'\nORDER BY hire_date;",
      },
      {
        title: "Payroll per department",
        sql: "SELECT department_id, COUNT(*) AS headcount, SUM(salary) AS payroll\nFROM employees\nGROUP BY department_id\nORDER BY payroll DESC;",
      },
    ],
    joinExamples: [
      {
        title: "Employees with their manager",
        sql: "SELECT e.first_name || ' ' || e.last_name AS employee,\n       m.first_name || ' ' || m.last_name AS manager\nFROM employees AS e\nLEFT JOIN employees AS m ON m.id = e.manager_id\nORDER BY employee;",
      },
      {
        title: "Project team members",
        sql: "SELECT p.name AS project, e.first_name, e.last_name, ep.role\nFROM projects AS p\nJOIN employee_projects AS ep ON ep.project_id = p.id\nJOIN employees AS e ON e.id = ep.employee_id\nORDER BY p.name, ep.role;",
      },
    ],
  },
  {
    id: "ecommerce",
    title: "E-commerce Database",
    description: "Customers, product categories, orders, order items and payments.",
    project: buildProject(
      "ecommerce",
      "E-commerce",
      [
        {
          name: "customers",
          columns: [
            id(),
            text("full_name", "100"),
            text("email", "120", true, true),
            text("country", "60"),
            date("created_on"),
          ],
        },
        { name: "categories", columns: [id(), text("name", "60", true, true)] },
        {
          name: "products",
          columns: [
            id(),
            text("name", "120"),
            fk("category_id"),
            money("price"),
            {
              name: "stock",
              type: "INTEGER",
              notNull: true,
              default: { kind: "literal", value: "0" },
            },
          ],
          checks: [{ name: "ck_products_price", expression: "price >= 0" }],
        },
        {
          name: "orders",
          columns: [
            id(),
            fk("customer_id"),
            date("ordered_on"),
            {
              name: "status",
              type: "VARCHAR",
              length: "20",
              notNull: true,
              default: { kind: "literal", value: "pending" },
            },
          ],
          indexes: [{ name: "idx_orders_customer", columns: ["customer_id"] }],
        },
        {
          name: "order_items",
          columns: [
            { name: "order_id", type: "INTEGER", pk: true },
            { name: "product_id", type: "INTEGER", pk: true },
            { name: "quantity", type: "INTEGER", notNull: true },
            money("unit_price"),
          ],
          checks: [{ name: "ck_order_items_quantity", expression: "quantity > 0" }],
        },
        {
          name: "payments",
          columns: [id(), fk("order_id"), money("amount"), text("method", "30"), date("paid_on")],
        },
      ],
      [
        { name: "fk_products_category", from: "products.category_id", to: "categories.id" },
        { name: "fk_orders_customer", from: "orders.customer_id", to: "customers.id" },
        {
          name: "fk_items_order",
          from: "order_items.order_id",
          to: "orders.id",
          onDelete: "CASCADE",
        },
        { name: "fk_items_product", from: "order_items.product_id", to: "products.id" },
        { name: "fk_payments_order", from: "payments.order_id", to: "orders.id" },
      ],
    ),
    insertSql: `INSERT INTO customers (id, full_name, email, country, created_on) VALUES
  (1, 'Vichet Long', 'vichet.long@example.com', 'Cambodia', '2024-01-03'),
  (2, 'Hana Yamada', 'hana.yamada@example.com', 'Japan', '2024-01-19'),
  (3, 'Daniel Lim', 'daniel.lim@example.com', 'Singapore', '2024-02-07'),
  (4, 'Sita Devi', 'sita.devi@example.com', 'India', '2024-03-12');

INSERT INTO categories (id, name) VALUES
  (1, 'Books'),
  (2, 'Electronics'),
  (3, 'Kitchen');

INSERT INTO products (id, name, category_id, price, stock) VALUES
  (1, 'SQL for Beginners', 1, 29.90, 100),
  (2, 'Bluetooth Speaker', 2, 49.00, 30),
  (3, 'Chef Knife', 3, 35.50, 25),
  (4, 'E-reader', 2, 129.00, 10),
  (5, 'Cookbook: Khmer Classics', 1, 24.00, 40);

INSERT INTO orders (id, customer_id, ordered_on, status) VALUES
  (1, 1, '2024-03-01', 'delivered'),
  (2, 2, '2024-03-05', 'shipped'),
  (3, 1, '2024-04-11', 'pending'),
  (4, 3, '2024-04-15', 'delivered');

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
  (1, 1, 2, 29.90),
  (1, 3, 1, 35.50),
  (2, 4, 1, 129.00),
  (3, 2, 1, 49.00),
  (3, 5, 2, 24.00),
  (4, 1, 1, 29.90);

INSERT INTO payments (id, order_id, amount, method, paid_on) VALUES
  (1, 1, 95.30, 'card', '2024-03-01'),
  (2, 2, 129.00, 'bank transfer', '2024-03-06'),
  (3, 4, 29.90, 'card', '2024-04-15');
`,
    selectExamples: [
      {
        title: "Low-stock products",
        sql: "SELECT name, stock\nFROM products\nWHERE stock < 30\nORDER BY stock;",
      },
      {
        title: "Orders by status",
        sql: "SELECT status, COUNT(*) AS orders\nFROM orders\nGROUP BY status;",
      },
    ],
    joinExamples: [
      {
        title: "Order totals",
        sql: "SELECT o.id AS order_id, c.full_name, SUM(oi.quantity * oi.unit_price) AS total\nFROM orders AS o\nJOIN customers AS c ON c.id = o.customer_id\nJOIN order_items AS oi ON oi.order_id = o.id\nGROUP BY o.id, c.full_name\nORDER BY total DESC;",
      },
      {
        title: "Unpaid orders",
        sql: "SELECT o.id, o.status, c.full_name\nFROM orders AS o\nJOIN customers AS c ON c.id = o.customer_id\nLEFT JOIN payments AS p ON p.order_id = o.id\nWHERE p.id IS NULL;",
      },
    ],
  },
  {
    id: "library",
    title: "Library Management Database",
    description: "Authors, books, members and book loans with due dates.",
    project: buildProject(
      "library",
      "Library Management",
      [
        { name: "authors", columns: [id(), text("name", "100"), text("country", "60", false)] },
        {
          name: "books",
          columns: [
            id(),
            text("title", "200"),
            fk("author_id"),
            text("isbn", "20", true, true),
            { name: "published_year", type: "INTEGER", notNull: false },
            {
              name: "copies",
              type: "INTEGER",
              notNull: true,
              default: { kind: "literal", value: "1" },
            },
          ],
          indexes: [{ name: "idx_books_author", columns: ["author_id"] }],
        },
        {
          name: "members",
          columns: [id(), text("name", "100"), text("email", "120", true, true), date("joined_on")],
        },
        {
          name: "loans",
          columns: [
            id(),
            fk("book_id"),
            fk("member_id"),
            date("loaned_on"),
            date("due_on"),
            date("returned_on", false),
          ],
          indexes: [{ name: "idx_loans_member", columns: ["member_id"] }],
        },
      ],
      [
        { name: "fk_books_author", from: "books.author_id", to: "authors.id" },
        { name: "fk_loans_book", from: "loans.book_id", to: "books.id" },
        { name: "fk_loans_member", from: "loans.member_id", to: "members.id" },
      ],
    ),
    insertSql: `INSERT INTO authors (id, name, country) VALUES
  (1, 'Ada Rivers', 'United Kingdom'),
  (2, 'Kosal Meas', 'Cambodia'),
  (3, 'Yuki Tanaka', 'Japan');

INSERT INTO books (id, title, author_id, isbn, published_year, copies) VALUES
  (1, 'Data at Dawn', 1, '978-0-00-000001-1', 2015, 3),
  (2, 'The Mekong Ledger', 2, '978-0-00-000002-8', 2019, 2),
  (3, 'Queries in the Rain', 3, '978-0-00-000003-5', 2021, 1),
  (4, 'Normal Forms', 1, '978-0-00-000004-2', 2023, 2);

INSERT INTO members (id, name, email, joined_on) VALUES
  (1, 'Nita Sam', 'nita.sam@example.com', '2023-05-01'),
  (2, 'Ben Hale', 'ben.hale@example.com', '2023-08-14'),
  (3, 'Kim Ly', 'kim.ly@example.com', '2024-01-20');

INSERT INTO loans (id, book_id, member_id, loaned_on, due_on, returned_on) VALUES
  (1, 1, 1, '2024-03-01', '2024-03-15', '2024-03-12'),
  (2, 2, 1, '2024-04-02', '2024-04-16', NULL),
  (3, 3, 2, '2024-04-05', '2024-04-19', '2024-04-25'),
  (4, 4, 3, '2024-04-10', '2024-04-24', NULL);
`,
    selectExamples: [
      {
        title: "Books published since 2019",
        sql: "SELECT title, published_year\nFROM books\nWHERE published_year >= 2019\nORDER BY published_year DESC;",
      },
      {
        title: "Open loans",
        sql: "SELECT id, book_id, member_id, due_on\nFROM loans\nWHERE returned_on IS NULL;",
      },
    ],
    joinExamples: [
      {
        title: "Books with authors",
        sql: "SELECT b.title, a.name AS author\nFROM books AS b\nJOIN authors AS a ON a.id = b.author_id\nORDER BY a.name, b.title;",
      },
      {
        title: "Loans returned late",
        sql: "SELECT m.name, b.title, l.due_on, l.returned_on\nFROM loans AS l\nJOIN members AS m ON m.id = l.member_id\nJOIN books AS b ON b.id = l.book_id\nWHERE l.returned_on > l.due_on;",
      },
    ],
  },
  {
    id: "school",
    title: "School Management Database",
    description: "Teachers, students, courses and enrollments with grades.",
    project: buildProject(
      "school",
      "School Management",
      [
        { name: "teachers", columns: [id(), text("name", "100"), text("subject", "60")] },
        {
          name: "students",
          columns: [
            id(),
            text("name", "100"),
            { name: "grade_level", type: "INTEGER", notNull: true },
            date("enrolled_on"),
          ],
        },
        {
          name: "courses",
          columns: [
            id(),
            text("title", "100"),
            fk("teacher_id"),
            { name: "credits", type: "INTEGER", notNull: true },
          ],
        },
        {
          name: "enrollments",
          columns: [
            { name: "student_id", type: "INTEGER", pk: true },
            { name: "course_id", type: "INTEGER", pk: true },
            { name: "score", type: "INTEGER", notNull: false },
          ],
          checks: [{ name: "ck_enrollments_score", expression: "score BETWEEN 0 AND 100" }],
        },
      ],
      [
        { name: "fk_courses_teacher", from: "courses.teacher_id", to: "teachers.id" },
        {
          name: "fk_enrollments_student",
          from: "enrollments.student_id",
          to: "students.id",
          onDelete: "CASCADE",
        },
        {
          name: "fk_enrollments_course",
          from: "enrollments.course_id",
          to: "courses.id",
          onDelete: "CASCADE",
        },
      ],
    ),
    insertSql: `INSERT INTO teachers (id, name, subject) VALUES
  (1, 'Mr. Vuthy', 'Mathematics'),
  (2, 'Ms. Clara', 'English'),
  (3, 'Dr. Ito', 'Computer Science');

INSERT INTO students (id, name, grade_level, enrolled_on) VALUES
  (1, 'Rotha', 10, '2023-09-01'),
  (2, 'Jamie', 11, '2022-09-01'),
  (3, 'Sreypov', 10, '2023-09-01'),
  (4, 'Arjun', 12, '2021-09-01');

INSERT INTO courses (id, title, teacher_id, credits) VALUES
  (1, 'Algebra II', 1, 4),
  (2, 'World Literature', 2, 3),
  (3, 'Intro to Databases', 3, 3);

INSERT INTO enrollments (student_id, course_id, score) VALUES
  (1, 1, 88),
  (1, 3, 95),
  (2, 2, 76),
  (2, 3, 81),
  (3, 1, 92),
  (4, 2, NULL);
`,
    selectExamples: [
      {
        title: "Students in grade 10",
        sql: "SELECT name, enrolled_on\nFROM students\nWHERE grade_level = 10\nORDER BY name;",
      },
      {
        title: "Average score per course",
        sql: "SELECT course_id, ROUND(AVG(score), 1) AS average_score\nFROM enrollments\nWHERE score IS NOT NULL\nGROUP BY course_id;",
      },
    ],
    joinExamples: [
      {
        title: "Report card",
        sql: "SELECT s.name AS student, c.title AS course, e.score\nFROM enrollments AS e\nJOIN students AS s ON s.id = e.student_id\nJOIN courses AS c ON c.id = e.course_id\nORDER BY s.name, c.title;",
      },
      {
        title: "Courses and teachers",
        sql: "SELECT c.title, t.name AS teacher, COUNT(e.student_id) AS students\nFROM courses AS c\nJOIN teachers AS t ON t.id = c.teacher_id\nLEFT JOIN enrollments AS e ON e.course_id = c.id\nGROUP BY c.id, c.title, t.name\nORDER BY students DESC;",
      },
    ],
  },
];

export function getSampleProject(id: string): SampleProject | undefined {
  return SAMPLE_PROJECTS.find((p) => p.id === id);
}

/** Full script for the SQL Editor: DDL (for the chosen dialect), INSERTs and example queries. */
export function sampleProjectScript(sample: SampleProject, ddl: string): string {
  const examples = [...sample.selectExamples, ...sample.joinExamples]
    .map((e) => `-- ${e.title}\n${e.sql}`)
    .join("\n\n");
  return `${ddl}\n-- Sample data\n${sample.insertSql}\n-- Example queries\n${examples}\n`;
}
