package com.kvcreations.kvsurround.data.database

import android.content.Context
import androidx.room.*
import kotlinx.coroutines.flow.Flow

/**
 * Unlimited scalable surround channels: supports 5.1, 7.1, 7.2, 7.2.2, 7.2.4, 9.2.4, up to 9.4.4+!
 */
enum class SpeakerChannel(
    val label: String,
    val shortCode: String,
    val isSurround: Boolean,
    val isSub: Boolean = false,
    val isHeight: Boolean = false,
    val defaultPan: Float = 0f,
    val defaultPosX: Float = 0.5f,
    val defaultPosY: Float = 0.5f
) {
    FRONT_LEFT("Front Left", "FL", false, false, false, -0.95f, 0.28f, 0.18f),
    FRONT_RIGHT("Front Right", "FR", false, false, false, 0.95f, 0.72f, 0.18f),
    CENTER("Center", "C", false, false, false, 0.0f, 0.50f, 0.12f),
    FRONT_WIDE_LEFT("Front Wide Left", "FWL", false, false, false, -0.92f, 0.14f, 0.36f),
    FRONT_WIDE_RIGHT("Front Wide Right", "FWR", false, false, false, 0.92f, 0.86f, 0.36f),
    SURROUND_LEFT("Surround Left", "SL", true, false, false, -0.88f, 0.12f, 0.56f),
    SURROUND_RIGHT("Surround Right", "SR", true, false, false, 0.88f, 0.88f, 0.56f),
    BACK_LEFT("Back Left", "BL", true, false, false, -0.72f, 0.28f, 0.86f),
    BACK_RIGHT("Back Right", "BR", true, false, false, 0.72f, 0.72f, 0.86f),
    TOP_FRONT_LEFT("Top Front Left (Height)", "TFL", true, false, true, -0.65f, 0.35f, 0.34f),
    TOP_FRONT_RIGHT("Top Front Right (Height)", "TFR", true, false, true, 0.65f, 0.65f, 0.34f),
    TOP_BACK_LEFT("Top Back Left (Height)", "TBL", true, false, true, -0.60f, 0.35f, 0.68f),
    TOP_BACK_RIGHT("Rear Height Right (TBR)", "TBR", true, false, true, 0.60f, 0.65f, 0.68f),
    OVERHEAD_LEFT("Overhead Left (Height)", "OHL", true, false, true, -0.50f, 0.34f, 0.50f),
    OVERHEAD_RIGHT("Overhead Right (Height)", "OHR", true, false, true, 0.50f, 0.66f, 0.50f),
    SUBWOOFER_1("Subwoofer 1", "SUB 1", false, true, false, -0.25f, 0.16f, 0.22f),
    SUBWOOFER_2("Subwoofer 2", "SUB 2", false, true, false, 0.25f, 0.84f, 0.76f),
    SUBWOOFER_3("Subwoofer 3", "SUB 3", false, true, false, 0.25f, 0.84f, 0.22f),
    SUBWOOFER_4("Subwoofer 4", "SUB 4", false, true, false, -0.25f, 0.16f, 0.76f);

    companion object {
        val STANDARD_8CH_TEST_ORDER = listOf(
            FRONT_LEFT,
            CENTER,
            FRONT_RIGHT,
            SURROUND_LEFT,
            SURROUND_RIGHT,
            BACK_LEFT,
            BACK_RIGHT,
            SUBWOOFER_1
        )

        fun formatList(channels: List<SpeakerChannel>): String =
            channels.joinToString(" + ") { it.shortCode }
    }
}

/**
 * Hardware channel type prompted while pairing any Bluetooth device:
 * - SINGLE_MONO (1.0): Single speaker (C, SUB 1–4, or individual channel)
 * - DOUBLE_STEREO (2.0): Left + Right pair (BL+BR, SL+SR, TFL+TFR, TBL+TBR, FWL+FWR)
 * - SYSTEM_2_1 (2.1): Left + Right + Sub (FL+FR+SUB 1, SL+SR+SUB 2, TBL+TBR+SUB 3, etc.)
 */
enum class BtSpeakerChannelMode(
    val label: String,
    val shortLabel: String,
    val badge: String
) {
    SINGLE_MONO("1.0 — Single Channel", "1.0 Single", "1.0 Mono"),
    DOUBLE_STEREO("2.0 — Double (L + R)", "2.0 (L+R)", "2.0 L+R"),
    SYSTEM_2_1("2.1 — L + R + Sub", "2.1 (L+R+Sub)", "2.1 L+R+Sub")
}

data class ChannelGroupPreset(
    val label: String,
    val channels: List<SpeakerChannel>
)

object ChannelGroupPresets {
    fun optionsFor(mode: BtSpeakerChannelMode): List<ChannelGroupPreset> = when (mode) {
        BtSpeakerChannelMode.SYSTEM_2_1 -> listOf(
            ChannelGroupPreset("FL + FR + SUB 1", listOf(SpeakerChannel.FRONT_LEFT, SpeakerChannel.FRONT_RIGHT, SpeakerChannel.SUBWOOFER_1)),
            ChannelGroupPreset("SL + SR + SUB 2", listOf(SpeakerChannel.SURROUND_LEFT, SpeakerChannel.SURROUND_RIGHT, SpeakerChannel.SUBWOOFER_2)),
            ChannelGroupPreset("BL + BR + SUB 2", listOf(SpeakerChannel.BACK_LEFT, SpeakerChannel.BACK_RIGHT, SpeakerChannel.SUBWOOFER_2)),
            ChannelGroupPreset("BL + BR + SUB 3", listOf(SpeakerChannel.BACK_LEFT, SpeakerChannel.BACK_RIGHT, SpeakerChannel.SUBWOOFER_3)),
            ChannelGroupPreset("TFL + TFR + SUB 3 (Height)", listOf(SpeakerChannel.TOP_FRONT_LEFT, SpeakerChannel.TOP_FRONT_RIGHT, SpeakerChannel.SUBWOOFER_3)),
            ChannelGroupPreset("TBL + TBR + SUB 4 (Height)", listOf(SpeakerChannel.TOP_BACK_LEFT, SpeakerChannel.TOP_BACK_RIGHT, SpeakerChannel.SUBWOOFER_4)),
            ChannelGroupPreset("FWL + FWR + SUB 3 (Wide)", listOf(SpeakerChannel.FRONT_WIDE_LEFT, SpeakerChannel.FRONT_WIDE_RIGHT, SpeakerChannel.SUBWOOFER_3))
        )
        BtSpeakerChannelMode.DOUBLE_STEREO -> listOf(
            ChannelGroupPreset("BL + BR (Back)", listOf(SpeakerChannel.BACK_LEFT, SpeakerChannel.BACK_RIGHT)),
            ChannelGroupPreset("SL + SR (Surround)", listOf(SpeakerChannel.SURROUND_LEFT, SpeakerChannel.SURROUND_RIGHT)),
            ChannelGroupPreset("FL + FR (Front)", listOf(SpeakerChannel.FRONT_LEFT, SpeakerChannel.FRONT_RIGHT)),
            ChannelGroupPreset("TFL + TFR (Front Height)", listOf(SpeakerChannel.TOP_FRONT_LEFT, SpeakerChannel.TOP_FRONT_RIGHT)),
            ChannelGroupPreset("TBL + TBR (Rear Height)", listOf(SpeakerChannel.TOP_BACK_LEFT, SpeakerChannel.TOP_BACK_RIGHT)),
            ChannelGroupPreset("OHL + OHR (Overhead L+R)", listOf(SpeakerChannel.OVERHEAD_LEFT, SpeakerChannel.OVERHEAD_RIGHT)),
            ChannelGroupPreset("FWL + FWR (Front Wide)", listOf(SpeakerChannel.FRONT_WIDE_LEFT, SpeakerChannel.FRONT_WIDE_RIGHT))
        )
        BtSpeakerChannelMode.SINGLE_MONO -> listOf(
            ChannelGroupPreset("C (Center)", listOf(SpeakerChannel.CENTER)),
            ChannelGroupPreset("FL", listOf(SpeakerChannel.FRONT_LEFT)),
            ChannelGroupPreset("FR", listOf(SpeakerChannel.FRONT_RIGHT)),
            ChannelGroupPreset("SL", listOf(SpeakerChannel.SURROUND_LEFT)),
            ChannelGroupPreset("SR", listOf(SpeakerChannel.SURROUND_RIGHT)),
            ChannelGroupPreset("BL", listOf(SpeakerChannel.BACK_LEFT)),
            ChannelGroupPreset("BR", listOf(SpeakerChannel.BACK_RIGHT)),
            ChannelGroupPreset("TFL (Front Height)", listOf(SpeakerChannel.TOP_FRONT_LEFT)),
            ChannelGroupPreset("TFR (Front Height)", listOf(SpeakerChannel.TOP_FRONT_RIGHT)),
            ChannelGroupPreset("TBL (Rear Height)", listOf(SpeakerChannel.TOP_BACK_LEFT)),
            ChannelGroupPreset("TBR (Rear Height)", listOf(SpeakerChannel.TOP_BACK_RIGHT)),
            ChannelGroupPreset("OHL (Overhead Left)", listOf(SpeakerChannel.OVERHEAD_LEFT)),
            ChannelGroupPreset("OHR (Overhead Right)", listOf(SpeakerChannel.OVERHEAD_RIGHT)),
            ChannelGroupPreset("SUB 1", listOf(SpeakerChannel.SUBWOOFER_1)),
            ChannelGroupPreset("SUB 2", listOf(SpeakerChannel.SUBWOOFER_2)),
            ChannelGroupPreset("SUB 3", listOf(SpeakerChannel.SUBWOOFER_3)),
            ChannelGroupPreset("SUB 4", listOf(SpeakerChannel.SUBWOOFER_4))
        )
    }
}

class SurroundTypeConverters {
    @TypeConverter
    fun fromChannel(channel: SpeakerChannel): String = channel.name

    @TypeConverter
    fun toChannel(value: String): SpeakerChannel =
        runCatching { SpeakerChannel.valueOf(value) }.getOrDefault(SpeakerChannel.FRONT_LEFT)

    @TypeConverter
    fun fromBtMode(mode: BtSpeakerChannelMode): String = mode.name

    @TypeConverter
    fun toBtMode(value: String): BtSpeakerChannelMode =
        runCatching { BtSpeakerChannelMode.valueOf(value) }.getOrDefault(BtSpeakerChannelMode.SINGLE_MONO)

    @TypeConverter
    fun fromChannelList(list: List<SpeakerChannel>): String =
        list.joinToString(",") { it.name }

    @TypeConverter
    fun toChannelList(csv: String): List<SpeakerChannel> {
        if (csv.isBlank()) return listOf(SpeakerChannel.FRONT_LEFT)
        return csv.split(",").mapNotNull { token ->
            runCatching { SpeakerChannel.valueOf(token.trim()) }.getOrNull()
        }.ifEmpty { listOf(SpeakerChannel.FRONT_LEFT) }
    }

    @TypeConverter
    fun fromChannelPositions(map: Map<SpeakerChannel, Pair<Float, Float>>): String =
        map.entries.joinToString(";") { (ch, xy) -> "${ch.name}:${xy.first}:${xy.second}" }

    @TypeConverter
    fun toChannelPositions(raw: String): Map<SpeakerChannel, Pair<Float, Float>> {
        if (raw.isBlank()) return emptyMap()
        val result = mutableMapOf<SpeakerChannel, Pair<Float, Float>>()
        raw.split(";").forEach { entry ->
            val parts = entry.split(":")
            if (parts.size == 3) {
                val ch = runCatching { SpeakerChannel.valueOf(parts[0]) }.getOrNull()
                val x = parts[1].toFloatOrNull()
                val y = parts[2].toFloatOrNull()
                if (ch != null && x != null && y != null) {
                    result[ch] = Pair(x.coerceIn(0.05f, 0.95f), y.coerceIn(0.06f, 0.94f))
                }
            }
        }
        return result
    }
}

@Entity(tableName = "speakers")
data class SpeakerEntity(
    @PrimaryKey val id: String, // Bluetooth MAC address
    val name: String,
    val channel: SpeakerChannel,
    val btChannelMode: BtSpeakerChannelMode = BtSpeakerChannelMode.SYSTEM_2_1,
    val assignedChannels: List<SpeakerChannel> = listOf(channel),
    val subGainDb: Float = 3.0f,
    val isConnected: Boolean = true,
    val volume: Float = 0.85f,
    val gainDb: Float = 0.0f,
    val isMuted: Boolean = false,
    val isSolo: Boolean = false,
    val distanceMeters: Float = 2.4f,
    val delayMs: Int = 0,
    val orientationDegrees: Int = 30,
    val posX: Float = 0.28f,
    val posY: Float = 0.22f,
    val channelPositions: Map<SpeakerChannel, Pair<Float, Float>> = emptyMap()
)

@Entity(tableName = "audio_presets")
data class AudioPresetEntity(
    @PrimaryKey val id: String,
    val name: String,
    val isDefault: Boolean = false,
    val masterVolume: Float = 0.8f,
    val bassGain: Float = 3.5f,
    val midGain: Float = -1.0f,
    val trebleGain: Float = 2.5f,
    val stereoWideningAperture: Float = 1.35f,
    val subwooferCrossoverHz: Int = 80
)

data class TopologySummary(
    val notation: String, // Dynamic: "6.2", "7.1", "7.2", "7.2.2", "7.2.4", "9.2.4", etc.
    val bedCount: Int,
    val subCount: Int,
    val heightCount: Int,
    val connectedUnits: Int,
    val channelMap: Map<SpeakerChannel, SpeakerEntity>
)

fun computeTopologySummary(speakers: List<SpeakerEntity>): TopologySummary {
    val connected = speakers.filter { it.isConnected }
    val channelMap = mutableMapOf<SpeakerChannel, SpeakerEntity>()
    val bed = mutableSetOf<SpeakerChannel>()
    val subs = mutableSetOf<SpeakerChannel>()
    val heights = mutableSetOf<SpeakerChannel>()

    connected.forEach { spk ->
        val channels = spk.assignedChannels.ifEmpty { listOf(spk.channel) }
        channels.forEach { ch ->
            channelMap[ch] = spk
            when {
                ch.isSub -> subs.add(ch)
                ch.isHeight -> heights.add(ch)
                else -> bed.add(ch)
            }
        }
    }

    val notation = if (heights.isNotEmpty()) {
        "${bed.size}.${subs.size}.${heights.size}"
    } else {
        "${bed.size}.${subs.size}"
    }

    return TopologySummary(
        notation = notation,
        bedCount = bed.size,
        subCount = subs.size,
        heightCount = heights.size,
        connectedUnits = connected.size,
        channelMap = channelMap
    )
}

@Dao
interface SpeakerDao {
    @Query("SELECT * FROM speakers")
    fun getAllSpeakers(): Flow<List<SpeakerEntity>>

    @Query("SELECT COUNT(*) FROM speakers")
    suspend fun getSpeakerCount(): Int

    @Query("SELECT * FROM speakers WHERE id = :id")
    suspend fun getSpeakerById(id: String): SpeakerEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSpeaker(speaker: SpeakerEntity)

    @Update
    suspend fun updateSpeaker(speaker: SpeakerEntity)

    @Delete
    suspend fun deleteSpeaker(speaker: SpeakerEntity)

    @Query("UPDATE speakers SET isConnected = :connected WHERE id = :id")
    suspend fun updateConnectionStatus(id: String, connected: Boolean)

    @Query("DELETE FROM speakers")
    suspend fun clearAll()
}

@Dao
interface PresetDao {
    @Query("SELECT * FROM audio_presets")
    fun getAllPresets(): Flow<List<AudioPresetEntity>>

    @Query("SELECT COUNT(*) FROM audio_presets")
    suspend fun getPresetCount(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPreset(preset: AudioPresetEntity)

    @Delete
    suspend fun deletePreset(preset: AudioPresetEntity)

    @Query("DELETE FROM audio_presets WHERE isDefault = 0")
    suspend fun clearCustomPresets()
}

@Database(
    entities = [SpeakerEntity::class, AudioPresetEntity::class],
    version = 5,
    exportSchema = false
)
@TypeConverters(SurroundTypeConverters::class)
abstract class KVSurroundDatabase : RoomDatabase() {
    abstract fun speakerDao(): SpeakerDao
    abstract fun presetDao(): PresetDao

    companion object {
        @Volatile
        private var INSTANCE: KVSurroundDatabase? = null

        fun getDatabase(context: Context): KVSurroundDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    KVSurroundDatabase::class.java,
                    "kv_surround_db"
                )
                    .fallbackToDestructiveMigration()
                    .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
