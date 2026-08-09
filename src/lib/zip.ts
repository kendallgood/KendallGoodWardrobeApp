/**
 * Minimal ZIP reader/writer, so a backup is one ordinary .zip file that any
 * computer can open — photos stay binary instead of ballooning as base64.
 *
 * Entries are written uncompressed (method 0); photos are already compressed,
 * so deflating them would cost time for almost no size win. Reading handles
 * both stored and deflated entries, so a zip re-saved by another tool still
 * imports.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export interface ZipEntry {
  name: string
  data: Blob
}

export async function createZip(entries: ZipEntry[]): Promise<Blob> {
  const encoder = new TextEncoder()
  const parts: BlobPart[] = []
  const central: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name)
    const buffer = await entry.data.arrayBuffer()
    const crc = crc32(new Uint8Array(buffer))
    const size = buffer.byteLength

    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true) // local file header signature
    local.setUint16(4, 20, true) // version needed
    local.setUint16(6, 0x0800, true) // UTF-8 filenames
    local.setUint16(8, 0, true) // stored
    local.setUint16(10, 0, true) // mod time
    local.setUint16(12, 0x2100, true) // mod date (2000-01-01, deterministic)
    local.setUint32(14, crc, true)
    local.setUint32(18, size, true)
    local.setUint32(22, size, true)
    local.setUint16(26, nameBytes.length, true)
    local.setUint16(28, 0, true) // extra length

    parts.push(local.buffer, nameBytes.buffer as ArrayBuffer, buffer)

    const cd = new Uint8Array(46 + nameBytes.length)
    const cdv = new DataView(cd.buffer)
    cdv.setUint32(0, 0x02014b50, true) // central directory signature
    cdv.setUint16(4, 20, true)
    cdv.setUint16(6, 20, true)
    cdv.setUint16(8, 0x0800, true)
    cdv.setUint16(10, 0, true)
    cdv.setUint16(12, 0, true)
    cdv.setUint16(14, 0x2100, true)
    cdv.setUint32(16, crc, true)
    cdv.setUint32(20, size, true)
    cdv.setUint32(24, size, true)
    cdv.setUint16(28, nameBytes.length, true)
    cdv.setUint32(42, offset, true) // relative offset of local header
    cd.set(nameBytes, 46)
    central.push(cd)

    offset += 30 + nameBytes.length + size
  }

  const centralSize = central.reduce((n, c) => n + c.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true) // end of central directory
  end.setUint16(8, entries.length, true)
  end.setUint16(10, entries.length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)

  return new Blob([...parts, ...central.map((c) => c.buffer as ArrayBuffer), end.buffer], {
    type: 'application/zip',
  })
}

async function inflateRaw(blob: Blob): Promise<Blob> {
  if (typeof DecompressionStream === 'undefined')
    throw new Error('This backup uses compression your browser cannot read.')
  const stream = blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).blob()
}

export async function readZip(file: Blob): Promise<Map<string, Blob>> {
  const tailSize = Math.min(file.size, 65_557) // max comment length + EOCD
  const tail = new DataView(await file.slice(file.size - tailSize).arrayBuffer())

  let eocd = -1
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('That file is not a wardrobe backup.')

  const entryCount = tail.getUint16(eocd + 10, true)
  const centralSize = tail.getUint32(eocd + 12, true)
  const centralOffset = tail.getUint32(eocd + 16, true)

  const central = new DataView(
    await file.slice(centralOffset, centralOffset + centralSize).arrayBuffer(),
  )
  const decoder = new TextDecoder()
  const out = new Map<string, Blob>()
  let p = 0

  for (let n = 0; n < entryCount; n++) {
    if (central.getUint32(p, true) !== 0x02014b50) break
    const method = central.getUint16(p + 10, true)
    const compressedSize = central.getUint32(p + 20, true)
    const nameLen = central.getUint16(p + 28, true)
    const extraLen = central.getUint16(p + 30, true)
    const commentLen = central.getUint16(p + 32, true)
    const localOffset = central.getUint32(p + 42, true)
    const name = decoder.decode(
      new Uint8Array(central.buffer, central.byteOffset + p + 46, nameLen),
    )

    // The local header repeats the name/extra lengths, and its extra field can
    // differ from the central one — always read the real lengths from it.
    const localHeader = new DataView(await file.slice(localOffset, localOffset + 30).arrayBuffer())
    const localNameLen = localHeader.getUint16(26, true)
    const localExtraLen = localHeader.getUint16(28, true)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const raw = file.slice(dataStart, dataStart + compressedSize)

    if (!name.endsWith('/')) out.set(name, method === 8 ? await inflateRaw(raw) : raw)
    p += 46 + nameLen + extraLen + commentLen
  }

  return out
}
