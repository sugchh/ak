import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"

import { ProductPage } from "@/components/product/product-page"
import { curly } from "@/lib/curly"
import { readMovedProduct, readProduct } from "@/lib/data/products"
import { addressIn } from "@/lib/folders"

// A product's page. It is drawn at each visit, so its price and its count are those of that moment: an order takes
// stock off with no hook that could have the page drawn again. There is no loader for it, or an address that names no
// product would answer 200 (FRM-31).

type Props = Readonly<{
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}>

/** What stood after the old address, such as the chosen option. */
function queryOf(asked: Awaited<Props["searchParams"]>) {
  const pairs = Object.entries(asked).flatMap(([name, value]) =>
    [value].flat().flatMap((one) => (one === undefined ? [] : [[name, one]]))
  )
  return pairs.length > 0 ? `?${new URLSearchParams(pairs).toString()}` : ""
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const product = await readProduct(slug)
  if (!product) return {}
  const [title, description] = [product.meta?.title, product.meta?.description].map((words) =>
    curly(words ?? "")
  )
  return {
    // The SEO tab's title stands as it was written, and the product's own goes before the store's name.
    title: title ? { absolute: title } : curly(product.title),
    description: description || curly(product.description ?? "") || undefined,
    alternates: { canonical: addressIn("products", product.slug) },
  }
}

export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params
  const product = await readProduct(slug)
  if (!product) {
    // A product that was published here before has moved for good (CAT-23).
    const moved = await readMovedProduct(slug)
    if (moved) permanentRedirect(`${encodeURI(moved)}${queryOf(await searchParams)}`)
    notFound()
  }
  return <ProductPage product={product} />
}
