import type { Access } from "payload"

/** For what the store writes by itself: nobody changes it from outside, whoever they are. */
export const nobody: Access = () => false
