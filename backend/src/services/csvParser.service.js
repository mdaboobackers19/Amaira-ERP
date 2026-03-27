import { parse } from "csv-parse/sync";

export const parseCSV = (buffer) => {
  const records = parse(buffer, {
    columns: true,
    skip_empty_lines: true,
  });

  return records;
};