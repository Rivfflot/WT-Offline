// Start the project agreement above the stock version stored in existing accounts.
const WTO_AGREEMENT_VERSION = 10001

let localAgreedEulaVersion = hardPersistWatched("localAgreedEulaVersion", 0)
let getEulaVersion = @() WTO_AGREEMENT_VERSION
