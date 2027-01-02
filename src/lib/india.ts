// India's 28 states and 8 union territories, by name. Each code is the ISO 3166-2 one in small letters.
export const STATES = [
  { value: "in-an", label: "Andaman and Nicobar Islands" },
  { value: "in-ap", label: "Andhra Pradesh" },
  { value: "in-ar", label: "Arunachal Pradesh" },
  { value: "in-as", label: "Assam" },
  { value: "in-br", label: "Bihar" },
  { value: "in-ch", label: "Chandigarh" },
  { value: "in-cg", label: "Chhattisgarh" },
  { value: "in-dh", label: "Dadra and Nagar Haveli and Daman and Diu" },
  { value: "in-dl", label: "Delhi" },
  { value: "in-ga", label: "Goa" },
  { value: "in-gj", label: "Gujarat" },
  { value: "in-hr", label: "Haryana" },
  { value: "in-hp", label: "Himachal Pradesh" },
  { value: "in-jk", label: "Jammu and Kashmir" },
  { value: "in-jh", label: "Jharkhand" },
  { value: "in-ka", label: "Karnataka" },
  { value: "in-kl", label: "Kerala" },
  { value: "in-la", label: "Ladakh" },
  { value: "in-ld", label: "Lakshadweep" },
  { value: "in-mp", label: "Madhya Pradesh" },
  { value: "in-mh", label: "Maharashtra" },
  { value: "in-mn", label: "Manipur" },
  { value: "in-ml", label: "Meghalaya" },
  { value: "in-mz", label: "Mizoram" },
  { value: "in-nl", label: "Nagaland" },
  { value: "in-od", label: "Odisha" },
  { value: "in-py", label: "Puducherry" },
  { value: "in-pb", label: "Punjab" },
  { value: "in-rj", label: "Rajasthan" },
  { value: "in-sk", label: "Sikkim" },
  { value: "in-tn", label: "Tamil Nadu" },
  { value: "in-ts", label: "Telangana" },
  { value: "in-tr", label: "Tripura" },
  { value: "in-up", label: "Uttar Pradesh" },
  { value: "in-uk", label: "Uttarakhand" },
  { value: "in-wb", label: "West Bengal" },
] as const

export type State = (typeof STATES)[number]["value"]

/** A state's name, such as West Bengal for in-wb. */
export const nameOfState = (code: State) => STATES.find(({ value }) => value === code)?.label
