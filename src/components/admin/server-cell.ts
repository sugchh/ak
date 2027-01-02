import type { DefaultServerCellComponentProps } from "payload"

/**
 * What a column's part gets that is drawn on the server. Payload draws each part of a field that only draws something in
 * the form too, where there is no row: it draws nothing there.
 */
export type ServerCellProps = Pick<DefaultServerCellComponentProps, "payload"> &
  Partial<Pick<DefaultServerCellComponentProps, "rowData">>
