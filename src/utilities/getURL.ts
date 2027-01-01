/** The address that the store answers at, such as https://artisankatha.com. */
export const getServerSideURL = () => process.env.NEXT_PUBLIC_SERVER_URL || "http://localhost:3000"
