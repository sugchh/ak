import {
  beforeChangeTraverseFields,
  deepCopyObjectSimple,
  type JsonObject,
  type PayloadRequest,
  type ValidationFieldError,
} from "payload"

type Draft = JsonObject & Readonly<{ id: number }>

/**
 * What Publish would refuse in a draft, which is saved with whatever it holds: each field by its path, with what stands
 * beside it then, in the order of the form. Payload's own walk asks the fields, as it does when somebody presses
 * Publish, so a check that a later field brings is asked here too.
 */
export async function refusedToPublish(
  req: PayloadRequest,
  list: "products" | "variants",
  draft: Draft
): Promise<ValidationFieldError[]> {
  const collection = req.payload.collections[list].config
  const data: JsonObject = { ...deepCopyObjectSimple(draft), _status: "published" }
  const errors: ValidationFieldError[] = []
  await beforeChangeTraverseFields({
    id: draft.id,
    collection,
    context: req.context,
    data,
    doc: draft,
    docWithLocales: draft,
    errors,
    fieldLabelPath: "",
    fields: collection.fields,
    global: null,
    mergeLocaleActions: [],
    operation: "update",
    overrideAccess: true,
    parentIndexPath: "",
    parentPath: "",
    parentSchemaPath: "",
    req,
    siblingData: data,
    siblingDoc: draft,
    siblingDocWithLocales: draft,
  })
  // The fields answer side by side, each as it is ready.
  const place = ({ path }: ValidationFieldError) =>
    collection.flattenedFields.findIndex(({ name }) => name === path.split(".")[0])
  return errors.sort((one, other) => place(one) - place(other))
}
