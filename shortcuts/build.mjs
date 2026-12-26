// On macOS, check a signed public template without importing or executing it.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("./grape-check.json", import.meta.url));
const target = fileURLToPath(new URL("../public/grape-check.shortcut", import.meta.url));
const template = JSON.parse(readFileSync(source, "utf8"));
const signing = process.argv.includes("--sign");
const actions = template.WFWorkflowActions.map(action => action.WFWorkflowActionParameters);
const from = field => field.Value.attachmentsByRange["{0, 1}"].OutputUUID;
assert.deepEqual(template.WFWorkflowImportQuestions.map(q => [q.ActionIndex, q.ParameterKey, q.DefaultValue]),
  [[0, "WFTextActionText", ""], [1, "WFTextActionText", ""]]);
assert.equal(actions[0].WFTextActionText, "");
assert.equal(actions[1].WFTextActionText, "");
assert.equal(actions.length, 4);
assert.equal(actions[2].WFHTTPMethod, "POST");
assert.equal(actions[2].WFHTTPBodyType, "JSON");
assert.equal(from(actions[2].WFURL), actions[0].UUID);
const fields = actions[2].WFJSONValues.Value.WFDictionaryFieldValueItems;
assert.equal(fields.length, 1);
assert.equal(fields[0].WFKey.Value.string, "token");
assert.equal(from(fields[0].WFValue), actions[1].UUID);
assert.equal(from(actions[3].WFNotificationActionBody), actions[2].UUID);

const dir = mkdtempSync(join(tmpdir(), "grape-widget-"));
try {
  const signed = signing ? join(dir, "signed.shortcut") : target;
  if (signing) {
    const input = join(dir, "template.shortcut");
    execFileSync("plutil", ["-convert", "binary1", "-o", input, source]);
    execFileSync("shortcuts", ["sign", "--mode", "anyone", "--input", input, "--output", signed]);
  }

  // Verify the embedded signature and compare the action graph. Shortcuts normalizes client metadata.
  const file = readFileSync(signed);
  assert.equal(file.toString("ascii", 0, 4), "AEA1");
  const header = file.subarray(12, 12 + file.readUInt32LE(8));
  const cert = execFileSync("plutil", ["-extract", "SigningCertificateChain.0", "raw", "-o", "-", "-"], { input: header });
  const key = new X509Certificate(Buffer.from(cert.toString(), "base64")).publicKey;
  const keyFile = join(dir, "public.pem");
  writeFileSync(keyFile, key.export({ type: "spki", format: "pem" }));
  const archive = join(dir, "archive");
  execFileSync("aea", ["decrypt", "-i", signed, "-sign-pub", keyFile, "-o", archive]);
  execFileSync("aa", ["extract", "-i", archive, "-d", dir, "-include-path", "Shortcut.wflow"]);
  const plist = JSON.parse(execFileSync("plutil", ["-convert", "json", "-o", "-", join(dir, "Shortcut.wflow")]));
  for (const field of ["WFWorkflowActions", "WFWorkflowImportQuestions", "WFWorkflowTypes"]) {
    assert.deepEqual(plist[field], template[field]);
  }
  if (signing) copyFileSync(signed, target);
  console.log("공개 단축어의 서명과 원본 동작, 가져오기 질문이 일치합니다.");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
