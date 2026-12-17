# TaskBoard ER Diagram

```mermaid
erDiagram
    users ||--o{ boards : owns
    users ||--o{ board_members : joins
    boards ||--o{ board_members : has
    boards ||--o{ columns : contains
    boards ||--o{ tags : defines
    columns ||--o{ tasks : contains
    users |o--o{ tasks : "assigned to"
    tasks ||--o{ task_tags : labelled
    tags ||--o{ task_tags : applies
    tasks ||--o{ comments : has
    users ||--o{ comments : writes

    users {
        INTEGER id PK
        TEXT name
        TEXT email UK
        TEXT password_hash
        TEXT created_at
    }

    boards {
        INTEGER id PK
        INTEGER user_id FK
        TEXT title
        TEXT description
        TEXT created_at
    }

    board_members {
        INTEGER id PK
        INTEGER board_id FK
        INTEGER user_id FK
        TEXT role
    }

    columns {
        INTEGER id PK
        INTEGER board_id FK
        TEXT title
        INTEGER position
    }

    tags {
        INTEGER id PK
        INTEGER board_id FK
        TEXT name
        TEXT color
    }

    tasks {
        INTEGER id PK
        INTEGER column_id FK
        TEXT title
        TEXT description
        TEXT priority
        TEXT due_date
        INTEGER position
        INTEGER assignee_id FK
        TEXT created_at
        TEXT updated_at
    }

    task_tags {
        INTEGER task_id PK,FK
        INTEGER tag_id PK,FK
    }

    comments {
        INTEGER id PK
        INTEGER task_id FK
        INTEGER user_id FK
        TEXT content
        TEXT created_at
    }
```

## Relationship notes

- `board_members` is the many-to-many join between `users` and `boards` and stores the `owner` / `member` role.
- Boards cascade-delete their members, columns, tags and (through columns) tasks. Tasks cascade-delete their tags links and comments.
- `tasks.assignee_id` is nullable and uses `ON DELETE SET NULL`; removing a member also clears their assignments on that board in application code.
- `columns.position` and `tasks.position` are zero-based integers. Ordering is renumbered within a transaction whenever a move occurs.
     