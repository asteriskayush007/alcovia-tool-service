
import {
  authorizeStudentAccess,
  getCallerAccess
} from "./services/authorization.js";

const tests = [
  {
    name: "Parent can access own child",
    run: () => authorizeStudentAccess("P001", "parent", "ST001"),
    expected: true
  },
  {
    name: "Parent cannot access another child",
    run: () => authorizeStudentAccess("P001", "parent", "ST003"),
    expected: "forbidden"
  },
  {
    name: "Teen can access own data",
    run: () => authorizeStudentAccess("ST001", "teen", "ST001"),
    expected: true
  },
  {
    name: "Teen cannot access another student",
    run: () => authorizeStudentAccess("ST001", "teen", "ST003"),
    expected: "forbidden"
  },
  {
    name: "Coach can access assigned student",
    run: () => authorizeStudentAccess("C01", "coach", "ST001"),
    expected: true
  },
  {
    name: "Coach cannot access unassigned student",
    run: () => authorizeStudentAccess("C01", "coach", "ST003"),
    expected: "forbidden"
  },
  {
    name: "Unknown student returns not_found",
    run: () => authorizeStudentAccess("P001", "parent", "ST999"),
    expected: "not_found"
  },
  {
    name: "Invalid role returns invalid_request",
    run: () => getCallerAccess("P001", "admin"),
    expected: "invalid_request"
  }
];

let passed = 0;

for (const test of tests) {
  const result = test.run();

  const actual = result.ok
    ? true
    : result.error.code;

  const success = actual === test.expected;

  console.log(
    `${success ? "PASS" : "FAIL"}: ${test.name}`
  );

  if (success) passed++;
}

console.log(`\nResults: ${passed}/${tests.length} tests passed.`);
