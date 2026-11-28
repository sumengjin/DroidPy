package org.droidpy.app.ui.settings

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/**
 * Native Android settings information architecture.
 *
 * Navigation is intentionally flat: Home -> one category. A category owns its
 * complete set of ordinary preferences; individual switches and simple choices
 * must not create further destinations. Complex managers may be hosted inside
 * a category, but should not introduce arbitrary nested settings routes.
 */
enum class NativeSettingsCategory(
    val title: String,
    val summary: String
) {
    APPEARANCE("外觀與背景", "主題、動態背景與透明度"),
    EDITOR("編輯器", "字體、縮排、換行與編輯輔助"),
    WORKSPACE("工作區與操作", "工作區布局、手勢與操作方式"),
    PYTHON("Python 與執行環境", "執行引擎與 Python 環境"),
    PACKAGES("套件管理", "Termux APT 與 Python PyPI 套件"),
    STORAGE("檔案與儲存", "工作檔案、備份與外部儲存"),
    LANGUAGE("語言與一般", "介面語言及一般偏好"),
    ABOUT("關於 DroidPy", "版本、更新與應用資訊")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NativeSettingsScreen(
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable (NativeSettingsCategory) -> Unit
) {
    var selectedCategoryName by rememberSaveable { mutableStateOf<String?>(null) }
    val selectedCategory = NativeSettingsCategory.values()
        .firstOrNull { it.name == selectedCategoryName }

    // One Back press returns from a category to the category list. There is no
    // category -> subcategory -> setting-item stack for ordinary preferences.
    BackHandler(enabled = true) {
        if (selectedCategory != null) selectedCategoryName = null else onClose()
    }

    Box(modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).background(MaterialTheme.colorScheme.background)) {
        Column(Modifier.fillMaxSize()) {
            TopAppBar(
                title = {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(selectedCategory?.title ?: "設定")
                        if (selectedCategory == null) {
                            Text(
                                "依 Android 使用習慣整理設定",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                },
                navigationIcon = {
                    if (selectedCategory != null) {
                        TextButton(onClick = { selectedCategoryName = null }) {
                            Text("‹ 返回")
                        }
                    } else {
                        TextButton(onClick = onClose) {
                            Text("完成")
                        }
                    }
                }
            )
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

            Box(Modifier.weight(1f).fillMaxWidth()) {
                androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize()) {
                    val wide = maxWidth >= 720.dp
                    if (wide) {
                        Row(Modifier.fillMaxSize()) {
                            CategoryList(
                                selected = selectedCategory,
                                onSelect = { selectedCategoryName = it.name },
                                modifier = Modifier.width(300.dp).fillMaxHeight()
                            )
                            Box(
                                Modifier.width(1.dp).fillMaxHeight()
                                    .background(MaterialTheme.colorScheme.outlineVariant)
                            )
                            Box(
                                Modifier.weight(1f).fillMaxHeight().padding(horizontal = 24.dp, vertical = 16.dp)
                            ) {
                                if (selectedCategory == null) {
                                    Text(
                                        "選擇左側分類以查看設定",
                                        modifier = Modifier.align(Alignment.Center),
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                } else {
                                    content(selectedCategory)
                                }
                            }
                        }
                    } else if (selectedCategory == null) {
                        CategoryList(
                            selected = null,
                            onSelect = { selectedCategoryName = it.name },
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        Box(Modifier.fillMaxSize().padding(horizontal = 20.dp, vertical = 16.dp)) {
                            content(selectedCategory)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CategoryList(
    selected: NativeSettingsCategory?,
    onSelect: (NativeSettingsCategory) -> Unit,
    modifier: Modifier = Modifier
) {
    LazyColumn(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        items(NativeSettingsCategory.values().toList(), key = { it.name }) { category ->
            val isSelected = selected == category
            Surface(
                color = if (isSelected) MaterialTheme.colorScheme.secondaryContainer
                    else MaterialTheme.colorScheme.surface,
                modifier = Modifier.fillMaxWidth().clickable { onSelect(category) }
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            category.title,
                            style = MaterialTheme.typography.titleMedium,
                            color = if (isSelected) MaterialTheme.colorScheme.onSecondaryContainer
                                else MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            category.summary,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    Text(
                        if (isSelected) "✓" else "›",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            HorizontalDivider(
                modifier = Modifier.padding(start = 20.dp),
                color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f)
            )
        }
    }
}
