import { getPool, closePool } from "../backend/src/db";
import { migrate } from "../backend/src/migrate";

migrate(getPool())
  .then((ran) => console.log(ran.length ? `Applied: ${ran.join(", ")}` : "Database is up to date."))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closePool);
