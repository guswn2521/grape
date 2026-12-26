import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { qrMatrix } from "../src/lib/pairing-qr.ts";

// Row-major 0/1 bytes independently generated with ReportLab 6-L byte mode.
// Core Image also decoded the rendered symbols back to these exact strings.
const vectors = [
  ["https://192.168.100.112:47832/#pair=AbCdEFGHIJKLMNOpqrstuvxyz_1234567890-abc123",
    "c90b42fdeceb336c3d9932c6c996499dfd9510ac0d603975c325bc92a429513e"],
  ["http://192.168.100.112:47833/grape.cer",
    "a628d1b9aa191c1f7c726d8ac46a501d1c8136355929926b85b3b5935384cc31"],
  ["q".repeat(120), "aee38b5cc835f0fdca0e6fdcad7b1abb294902404552dbcdba188d7257e612d4"],
  ["w".repeat(134), "13992b0cc64ca83487edff539f71fea9fa07d335ff18d852c1b3d9a3786171c6"],
];

test("기기 연결과 인증서 주소를 표준 QR 모듈 배열로 만든다", () => {
  for (const [text, expected] of vectors) {
    const rows = qrMatrix(text);
    assert.equal(rows.length, 41);
    for (const row of rows) {
      assert.equal(row.length, 41);
      for (const cell of row) assert.equal(typeof cell, "boolean");
    }
    assert.equal(createHash("sha256").update(Buffer.from(rows.flat())).digest("hex"), expected);
  }
});

test("길거나 잘못된 주소를 잘라서 QR로 표시하지 않는다", () => {
  for (const text of ["", "연결", "a".repeat(135), "url\n", "a\0b"]) {
    assert.throws(() => qrMatrix(text), RangeError);
  }
});
