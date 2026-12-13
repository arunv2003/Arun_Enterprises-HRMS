import mongoose from 'mongoose';
import { backfillEmployeeCodes } from '@/services/employee.service';

async function main() {
  const result = await backfillEmployeeCodes();
  console.log(
    `Employee ID backfill complete: ${result.updated} of ${result.total} employee(s) updated.`
  );
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
