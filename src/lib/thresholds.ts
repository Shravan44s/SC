/**
 * Limits shared by the server modules and the 3D scenes, so a scene never shows a different line than the API used.
 * Plain constants with no server imports, so client code may read them.
 */

/** Leaf above this moisture at buying, in percent, counts as wet. */
export const WET_AT_BUYING = 15;
/** A store at or below this relative humidity, in percent, counts as dry. Lots in wetter stores are flagged to move. */
export const DRY_STORE_MAX_HUMIDITY = 65;
/** Threshing removes stems and sand. A lot losing up to this share, in percent, is on the expected yield. */
export const THRESHING_LOSS_EXPECTED_PCT = 16;
/** Above this threshing loss, in percent, a lot needs a look. */
export const THRESHING_LOSS_HIGH_PCT = 18;
