import "react"

declare global {
  namespace NodeJS {
    /**
     * The settings that the store and its tests read. Each may be missing, and a name after a dot that isn't here
     * is a type error, so read each that way. Next.js, too, writes one that starts with NEXT_PUBLIC_ into the
     * browser's code only where it stands after a dot.
     */
    interface ProcessEnv {
      DATABASE_URL?: string
      FILE_STORAGE?: string
      MEDIA_DIR?: string
      NEXT_PUBLIC_SERVER_URL?: string
      PAYLOAD_PUBLIC_SERVER_URL?: string
      PAYLOAD_SECRET?: string
      PREVIEW_SECRET?: string
      S3_ACCESS_KEY_ID?: string
      S3_BUCKET?: string
      S3_ENDPOINT?: string
      S3_SECRET_ACCESS_KEY?: string
      /** The tests' own. */
      AK_RUN?: string
      AK_RUN_FOLDER?: string
      CI?: string
      E2E_PROJECTS?: string
      FAKES?: string
    }
  }
}

declare module "react" {
  /** A part hands its stylesheet a value by a name of its own, such as --longest. */
  interface CSSProperties {
    [name: `--${string}`]: string | number | undefined
  }
}
