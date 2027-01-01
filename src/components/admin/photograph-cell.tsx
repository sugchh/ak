import { Thumbnail } from "@payloadcms/ui"
import type { DefaultServerCellComponentProps, Payload } from "payload"

import { mainOf } from "@/lib/photographs/main"

type Row = Readonly<{ image: number; main: boolean }>

/** A product's photographs as its list has them, each with its number alone, but for those that are gone. */
function rowsOf(photographs: unknown): Row[] {
  const rows: unknown[] = Array.isArray(photographs) ? photographs : []
  return rows.flatMap((row) =>
    typeof row === "object" && row !== null && "image" in row && typeof row.image === "number"
      ? [{ image: row.image, main: "main" in row && row.main === true }]
      : []
  )
}

async function mainPhotograph(payload: Payload, photographs: unknown) {
  const main = mainOf(rowsOf(photographs))
  if (!main) return null
  const select = { filename: true, sizes: true, updatedAt: true, url: true } as const
  const id = main.image
  return payload.findByID({ collection: "media", id, depth: 0, disableErrors: true, select })
}

type Props = Pick<DefaultServerCellComponentProps, "payload"> &
  Partial<Pick<DefaultServerCellComponentProps, "rowData">>

/** The small copy of a product's main photograph, in the admin panel's list of products (CAT-26). */
export async function PhotographCell({ payload, rowData }: Props) {
  // Payload draws each part of such a field in the form too, where there is no row.
  if (!rowData) return null
  const photograph = await mainPhotograph(payload, rowData["photographs"])
  const address = photograph?.sizes?.small?.url ?? photograph?.url
  if (!photograph || !address) return "–"
  return (
    // As large as Payload draws one in the list of photographs, by its own classes.
    <div className="file">
      <Thumbnail
        className="file__thumbnail"
        size="small"
        doc={{ filename: photograph.filename }}
        fileSrc={address}
        // A browser would show the old picture of one that was cut again.
        imageCacheTag={photograph.updatedAt}
      />
    </div>
  )
}
