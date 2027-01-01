import { expect, signIn, test } from "../fixtures"
import { expectNoFault, PAGES } from "./pages"

// Every page, at a phone's width and a laptop's (DEV-11): it opens where it should, and the automatic
// checks find nothing on it.
for (const { path, as } of PAGES) {
  test(`${path} opens, and holds no fault`, async ({ page, shopper }) => {
    if (as === "shopper") await signIn(page, shopper)
    const answer = await page.goto(path)
    expect(answer?.status()).toBe(200)
    await expect(page.getByRole("main")).not.toBeEmpty()

    await expectNoFault(page)
    expect(new URL(page.url()).pathname).toBe(path)
  })
}

// Ticket #18 builds the home, and takes this case away with the redirect of next.config.ts.
test("the way home leads to About until there is a home, and no browser keeps that", async ({
  page,
}) => {
  const answer = await page.request.get("/", { maxRedirects: 0 })
  expect([answer.status(), answer.headers()["location"]]).toEqual([307, "/about"])
  await page.goto("/")
  await expect(page).toHaveURL("/about")
})
