package com.pressurediary.models

import kotlinx.serialization.Serializable
import org.jetbrains.exposed.sql.Table

object Users : Table("users") {
    val id           = integer("id").autoIncrement()
    val username     = varchar("username", 64).uniqueIndex()
    val passwordHash = varchar("password_hash", 255)
    override val primaryKey = PrimaryKey(id)
}

@Serializable
data class UserSession(val userId: Int, val username: String)

@Serializable
data class AuthRequest(val username: String, val password: String)

@Serializable
data class AuthResponse(val username: String)
