import assert from "node:assert/strict";
import test from "node:test";
import { napicRows } from "../src/lib/napic.ts";

const head = '\uFEFFDistrict,Land/Parcel Area,Main Floor Area,Mukim,"Month, Year of Transaction Date",Property Type,Road Name,Scheme Name/Area,Tenure,Transaction Price,Unit,Unit,Unit Level';
const now = Date.parse("2026-12-20");
test("keeps recent, comparable sales of the state asked for, in square feet", () => {
  const rows = napicRows([head,
    'Gombak,130,150,Rawang,"October, 2026",2 - 2 1/2 Storey Terraced,JALAN 1,TAMAN UJI,Freehold,"RM 500,000",sq.m,sq.m,',
    'Gombak,75,,Rawang,"October, 2026",Condominium/Apartment,,KONDO UJI,Leasehold,"RM 300,000",sq.m,sq.m,3',
    'Gombak,130,150,Rawang,"October, 2021",2 - 2 1/2 Storey Terraced,JALAN 1,TAMAN UJI,Freehold,"RM 500,000",sq.m,sq.m,',
    'Gombak,130,150,Rawang,"October, 2026",Low-Cost House,JALAN 1,TAMAN UJI,Freehold,"RM 90,000",sq.m,sq.m,',
    'Seremban,130,150,Rasah,"October, 2026",Detached,JALAN 1,TAMAN LAIN,Freehold,"RM 900,000",sq.m,sq.m,'].join("\n"), "Selangor", now);
  assert.deepEqual(rows.map((r) => [r.scheme, r.category, r.price, r.dated, Math.round(r.land_sqft ?? 0), Math.round(r.built_up_sqft ?? 0)]), [["TAMAN UJI", "Double Storey Terrace", 500000, "2026-10-01", 1399, 1615], ["KONDO UJI", "Condominium", 300000, "2026-10-01", 0, 807]]);
});
test("a changed layout stops the copy", () => assert.throws(() => napicRows("A,B\n1,2", "Selangor", now), /layout/));
