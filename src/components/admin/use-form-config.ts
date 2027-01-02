"use client"

import { useConfig, useDocumentInfo } from "@payloadcms/ui"

/** The config of the list or the setting whose form this part stands in, or null where Payload has none. */
export function useFormConfig() {
  const { collectionSlug, globalSlug } = useDocumentInfo()
  const { getEntityConfig } = useConfig()
  return collectionSlug
    ? getEntityConfig({ collectionSlug })
    : getEntityConfig({ globalSlug: globalSlug ?? "" })
}
