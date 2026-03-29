package com.pressurediary

import com.pressurediary.models.Readings
import com.pressurediary.models.Users
import org.jetbrains.exposed.sql.Database
import org.jetbrains.exposed.sql.SchemaUtils
import org.jetbrains.exposed.sql.transactions.transaction

object DatabaseFactory {
    fun init() {
        val dbPath = System.getProperty("db.path", "./pressure_diary.db")
        Database.connect(
            url = "jdbc:sqlite:$dbPath",
            driver = "org.sqlite.JDBC"
        )
        transaction {
            // Creates missing tables and adds missing columns to existing tables
            SchemaUtils.createMissingTablesAndColumns(Users, Readings)
        }
    }
}
