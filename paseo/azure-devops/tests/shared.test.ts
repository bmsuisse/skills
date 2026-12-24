import { describe, expect, test } from "bun:test";
import { htmlToText, textToHtml } from "../shared/html";
import { homeUrl, parseAdoRemote, renderPrompt, workItemBranch, workItemUrl } from "../shared/remote";

describe("parseAdoRemote", () => {
  test.each([
    ["https://dev.azure.com/bmeurope/BMS%20-%20Data/_git/OneHub", "bmeurope", "BMS - Data", "OneHub"],
    ["https://bmeurope@dev.azure.com/bmeurope/BMS%20-%20Data/_git/OneHub", "bmeurope", "BMS - Data", "OneHub"],
    ["https://bmeurope.visualstudio.com/DefaultCollection/Proj/_git/Repo", "bmeurope", "Proj", "Repo"],
    ["https://bmeurope.visualstudio.com/Proj/_git/Repo.git", "bmeurope", "Proj", "Repo"],
    ["git@ssh.dev.azure.com:v3/bmeurope/BMS%20-%20Data/OneHub", "bmeurope", "BMS - Data", "OneHub"],
    ["bmeurope@vs-ssh.visualstudio.com:v3/bmeurope/Proj/Repo\n", "bmeurope", "Proj", "Repo"],
  ])("%s", (remote, organization, project, repository) => {
    expect(parseAdoRemote(remote)).toEqual({ organization, project, repository });
  });

  test("other hosts", () => {
    expect(parseAdoRemote("https://github.com/bmsuisse/skills.git")).toBeNull();
    expect(parseAdoRemote("")).toBeNull();
  });
});

test("urls encode the project", () => {
  const target = { organization: "bmeurope", project: "BMS - Data" };
  expect(workItemUrl(target, 42)).toBe("https://dev.azure.com/bmeurope/BMS%20-%20Data/_workitems/edit/42");
  expect(homeUrl({ ...target, repository: "One Hub" })).toBe("https://dev.azure.com/bmeurope/BMS%20-%20Data/_git/One%20Hub/pullrequests");
  expect(homeUrl({ ...target, repository: null })).toBe("https://dev.azure.com/bmeurope/BMS%20-%20Data");
});

test("workItemBranch", () => {
  expect(workItemBranch(12, "Fix: Login über SSO times out!")).toBe("wi/12-fix-login-uber-sso-times-out");
  expect(workItemBranch(7, "???")).toBe("wi/7");
  expect(workItemBranch(1, "a".repeat(80)).length).toBeLessThanOrEqual("wi/1-".length + 40);
});

test("renderPrompt", () => {
  const values = { url: "https://x/1", id: 1, title: "T" };
  expect(renderPrompt("do {url}", values)).toBe("do https://x/1");
  expect(renderPrompt("  ", values)).toBe("do https://x/1");
  expect(renderPrompt("#{id} {title}: {url}", values)).toBe("#1 T: https://x/1");
});

describe("html", () => {
  test("htmlToText", () => {
    expect(htmlToText("<div>Hello&nbsp;<b>world</b></div><div>a &amp; b</div><ul><li>one</li><li>two</li></ul>")).toBe(
      "Hello world\na & b\n\n- one\n- two",
    );
    expect(htmlToText("line<br/>next &#39;q&#x27;")).toBe("line\nnext 'q'");
    expect(htmlToText(null)).toBe("");
  });

  test("textToHtml escapes and round-trips", () => {
    const text = "a < b & c\n\nnext";
    expect(textToHtml(text)).toBe("<div>a &lt; b &amp; c</div><div><br></div><div>next</div>");
    expect(htmlToText(textToHtml(text))).toBe(text);
    expect(textToHtml("  ")).toBe("");
  });
});
