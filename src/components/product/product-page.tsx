import { ChalkAside } from "@/components/editorial/chalk-aside"
import { WrittenHeading, WrittenWords } from "@/components/editorial/written-words"
import { HOME_CRUMB } from "@/components/layout/navigation"
import { PageBreadcrumb } from "@/components/layout/page-breadcrumb"
import { Gallery } from "@/components/product/gallery"
import { StockBesidePrice, StockUnderPrice } from "@/components/product/stock-line"
import { Fold } from "@/components/ui/fold"
import { pageContainer, phoneInset4 } from "@/lib/layout"
import { formatINR } from "@/lib/money"
import {
  factsOf,
  isRead,
  netQuantity,
  offerOf,
  provenanceOf,
  stockLine,
  type Fact,
} from "@/lib/product"
import { HEADINGS, INCLUDING_GST, SELLER } from "@/lib/product-words"
import { JsonLd, productJsonLd } from "@/lib/seo/json-ld"
import type { Product } from "@/payload-types"
import { getServerSideURL } from "@/utilities/getURL"

// A product's page, as SareeLaptop, SareePhone, PieceTablet and the two sold pieces draw it: sheets of cotton on
// cloth. It draws what the product holds. What a shopper does with it comes with later steps, each in the place that
// the drawings give it: the bag, the delivery check, the full-screen photograph, and similar products.

const SHEET = `rounded-md bg-cotton px-4 shadow-rest md:rounded-lg md:px-8 forced-colors:border ${phoneInset4}`

/** The name, where it is from, its price and how many are left. */
function Buying({ product }: Readonly<{ product: Product }>) {
  const { title, subtitle, craft, stockNature, assortedNote } = product
  const { price, left } = offerOf(product)
  const line = stockLine(stockNature, left)
  const isSold = line.state === "sold"
  const provenance = provenanceOf(product)
  return (
    <div className={`${SHEET} py-5 md:py-8 lg:pt-6`}>
      {!isSold && (
        <div className="mb-2">
          <ChalkAside state="product" />
        </div>
      )}
      <div className="@container">
        <h1 className="text-h1">
          <WrittenHeading text={title} />
        </h1>
      </div>
      {subtitle?.trim() && (
        <p className="mt-2 text-dust lg:mt-1">
          <WrittenWords text={subtitle} />
        </p>
      )}
      {isRead(craft) && (
        <p className="mt-4 lg:mt-3">
          <span className="font-bold">
            <WrittenWords text={craft.title} />
          </span>
          {provenance && ` ${provenance}`}.
        </p>
      )}
      <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 lg:mt-5">
        {price !== null && (
          <span>
            <span className={`tabular-nums ${isSold ? "font-bold text-dust" : "text-price"}`}>
              {formatINR(price)}
            </span>{" "}
            <span className="ml-1 text-small text-dust">{INCLUDING_GST}</span>
          </span>
        )}
        <StockBesidePrice line={line} />
      </p>
      <StockUnderPrice line={line} />
      {stockNature === "assorted" && assortedNote?.trim() && (
        <p className="mt-3 text-balance lg:mt-2">
          <WrittenWords text={assortedNote} />
        </p>
      )}
    </div>
  )
}

/**
 * One fact: its term in a column of its own, and its words. Where the list has no room for both, as with the text
 * enlarged, the words go under their term. The list's width counts in its own letters, so enlarged text narrows it.
 */
const FactRow = ({ term, words }: Fact) => (
  <div className="grid gap-x-4 gap-y-0.5 border-t-1 border-rule py-3 lg:py-2.5 @min-[19em]:grid-cols-[6.5rem_minmax(0,1fr)] @min-[27em]:grid-cols-[10.5rem_minmax(0,1fr)]">
    <dt className="text-dust">
      <WrittenWords text={term} />
    </dt>
    <dd className="max-w-108">
      <WrittenWords text={words} />
    </dd>
  </div>
)

/** What the store says of the product: its description, and its facts. */
function About({ product }: Readonly<{ product: Product }>) {
  const paragraphs = (product.description ?? "").split(/\n\s*\n/).filter((words) => words.trim())
  const facts = factsOf(product)
  if (paragraphs.length === 0 && facts.length === 0) return null
  return (
    <section aria-labelledby="about-piece" className={`${SHEET} pt-5 pb-2 md:pt-8 md:pb-5`}>
      <h2 id="about-piece" className="text-h3">
        {HEADINGS.about}
      </h2>
      <div className="mt-3 max-w-reading space-y-4">
        {paragraphs.map((words, index) => (
          <p key={index} className="whitespace-pre-line">
            <WrittenWords text={words} />
          </p>
        ))}
      </div>
      <dl className="@container mt-4 text-small">
        {/* A set has a length for each of its parts, so rows are told apart by their place. */}
        {facts.map((fact, index) => (
          <FactRow key={index} {...fact} />
        ))}
      </dl>
    </section>
  )
}

/**
 * What the law on packed goods asks a seller to state of each product. The seller's address, consumer care and the
 * grievance officer join it with step 7, which gives Business details their fields.
 */
function SellerDetails({ product }: Readonly<{ product: Product }>) {
  const { itemType } = product
  const { price, sku } = offerOf(product)
  const rows = [
    { term: SELLER.name, words: isRead(itemType) && itemType.title },
    { term: SELLER.quantity, words: netQuantity(product) },
    {
      term: SELLER.price,
      words: price !== null && (
        <>
          <span className="font-bold tabular-nums">{formatINR(price)}</span> {SELLER.taxes}
        </>
      ),
    },
    { term: SELLER.origin, words: SELLER.country },
    { term: SELLER.code, words: sku },
  ]
  return (
    <div className={`${SHEET} py-1 md:py-2`}>
      <Fold title={HEADINGS.seller}>
        <dl className="grid gap-y-3 text-small">
          {rows.map(
            ({ term, words }) =>
              words && (
                <div key={term} className="flex flex-wrap gap-x-3">
                  <dt className="basis-50 text-dust">{term}</dt>
                  <dd className="min-w-0 grow basis-30">{words}</dd>
                </div>
              )
          )}
        </dl>
      </Fold>
    </div>
  )
}

export function ProductPage({ product }: Readonly<{ product: Product }>) {
  return (
    <div className="min-h-[inherit] bg-cloth">
      <JsonLd data={productJsonLd(product, getServerSideURL())} />
      <div className={`${pageContainer} pt-4 pb-10 md:pt-6 md:pb-16`}>
        <div className="grid grid-cols-1 gap-3 md:gap-5 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-6">
          <div className="min-w-0">
            {/* The shop joins the trail with its page, at ticket #13. */}
            <PageBreadcrumb trail={[HOME_CRUMB]} />
            <div className="mt-2">
              <Gallery product={product} />
            </div>
          </div>
          {/* Its first line stands level with the photograph's top: under the trail's 44 px and 8 px more. */}
          <div className="flex min-w-0 flex-col gap-3 md:gap-5 lg:row-span-2 lg:mt-13">
            <Buying product={product} />
            <About product={product} />
          </div>
          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <SellerDetails product={product} />
          </div>
        </div>
      </div>
    </div>
  )
}
