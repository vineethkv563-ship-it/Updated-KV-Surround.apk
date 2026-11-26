package com.kvcreations.kvsurround.audio

import android.content.Context
import android.media.AudioManager
import android.media.MediaCodecList
import android.os.Build

enum class CodecSupportLevel {
    SUPPORTED_PLATFORM_DECODER,
    PASSTHROUGH_OR_DOWNMIX_ONLY,
    UNSUPPORTED_LICENSE_REQUIRED
}

data class AndroidCodecCapability(
    val id: String,
    val displayName: String,
    val family: String,
    val mimeType: String,
    val supportLevel: CodecSupportLevel,
    val explanation: String,
    val fallbackRecommendation: String
)

/**
 * Queries real Android MediaCodecList & Spatializer APIs to determine legitimate
 * Dolby / DTS / Multichannel PCM codec availability without claiming unauthorized certification.
 */
class AudioFormatInspector(private val context: Context) {

    fun inspectDeviceCodecs(): List<AndroidCodecCapability> {
        val availableMimes = mutableSetOf<String>()
        runCatching {
            val codecList = MediaCodecList(MediaCodecList.REGULAR_CODECS)
            for (info in codecList.codecInfos) {
                if (info.isEncoder) continue
                for (type in info.supportedTypes) {
                    availableMimes.add(type.lowercase())
                }
            }
        }

        val hasSpatializer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S_V2) {
            runCatching {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
                am?.spatializer?.isAvailable == true
            }.getOrDefault(false)
        } else {
            false
        }

        fun check(
            id: String,
            name: String,
            family: String,
            mime: String,
            requiresSpatializerForAtmos: Boolean = false,
            fallback: String
        ): AndroidCodecCapability {
            val found = availableMimes.contains(mime.lowercase())
            val level = when {
                requiresSpatializerForAtmos && found && hasSpatializer -> CodecSupportLevel.PASSTHROUGH_OR_DOWNMIX_ONLY
                found -> CodecSupportLevel.SUPPORTED_PLATFORM_DECODER
                else -> CodecSupportLevel.UNSUPPORTED_LICENSE_REQUIRED
            }
            val explanation = when (level) {
                CodecSupportLevel.SUPPORTED_PLATFORM_DECODER ->
                    "Platform MediaCodec exposes $mime on this Android device (OEM decoder; app is not independently Dolby/DTS certified)."
                CodecSupportLevel.PASSTHROUGH_OR_DOWNMIX_ONLY ->
                    "Platform exposes $mime + Spatializer API. Height object rendering depends on hardware/eARC; otherwise compatible downmix is used."
                CodecSupportLevel.UNSUPPORTED_LICENSE_REQUIRED ->
                    "No platform decoder found for $mime. Requires licensed OEM codec or HDMI passthrough hardware."
            }
            return AndroidCodecCapability(
                id = id,
                displayName = name,
                family = family,
                mimeType = mime,
                supportLevel = level,
                explanation = explanation,
                fallbackRecommendation = fallback
            )
        }

        return listOf(
            check("pcm_flac", "Multichannel PCM / FLAC", "PCM", "audio/flac", fallback = "Direct AudioTrack PCM output."),
            check("ac3", "Dolby Digital (AC-3 5.1)", "Dolby", "audio/ac3", fallback = "Transcode to 5.1 PCM/FLAC or use Movie Surround upmix."),
            check("eac3", "Dolby Digital Plus (E-AC-3)", "Dolby", "audio/eac3", fallback = "Decode to Multichannel PCM or apply Movie Surround matrix."),
            check("truehd", "Dolby TrueHD (Lossless)", "Dolby", "audio/true-hd", fallback = "Convert to lossless 24-bit Multichannel FLAC."),
            check("atmos", "Dolby Atmos (E-AC-3 JOC)", "Dolby", "audio/eac3-joc", requiresSpatializerForAtmos = true, fallback = "Use Virtual 3D Mode (clearly distinct from native Atmos)."),
            check("dts", "DTS Digital Surround", "DTS", "audio/vnd.dts", fallback = "Convert to 5.1 PCM/FLAC or use Movie Surround upmix."),
            check("dts_hd", "DTS-HD HR / Master Audio", "DTS", "audio/vnd.dts.hd", fallback = "Convert to lossless 5.1/7.1 FLAC for bit-accurate channels."),
            check("dts_x", "DTS:X (Object Audio)", "DTS", "audio/vnd.dts.uhd", fallback = "Use Virtual 3D Mode or discrete bed channel downmix.")
        )
    }
}
