"""Refresh small, verbatim teaching excerpts from pinned public source revisions.

Run from any directory: python scripts/update_sources.py
Only public source is downloaded; no model code is executed.
"""
import ast
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
REVISIONS = {
    "vllm": "8cbf54392096bb54c605d75e7ec1f6c3fc21d318",
    "vllm-ascend": "14fee16806a87674424f821a252a14d80aceab52",
}
FILES = {
    "slot_mapping": ("vllm-ascend", "vllm_ascend/ops/triton/block_table/compute_slot_mappings.py"),
    "connector": ("vllm-ascend", "vllm_ascend/distributed/kv_transfer/kv_p2p/mooncake/connector.py"),
    "glm_groups": ("vllm-ascend", "vllm_ascend/models/glm5next/cache_config.py"),
    "glm_mtp": ("vllm-ascend", "vllm_ascend/models/glm5next/mtp.py"),
    "mamba_config": ("vllm-ascend", "vllm_ascend/patch/platform/patch_mamba_config.py"),
    "mamba_abstract": ("vllm", "vllm/model_executor/layers/mamba/abstract.py"),
    "scheduler": ("vllm", "vllm/v1/core/sched/scheduler.py"),
    "proxy": ("vllm-ascend", "examples/disaggregated_prefill_v1/load_balance_proxy_server_example.py"),
    "base": ("vllm-ascend", "vllm_ascend/distributed/kv_transfer/kv_p2p/mooncake/base_scheduler.py"),
    "pull": ("vllm-ascend", "vllm_ascend/distributed/kv_transfer/kv_p2p/mooncake/pull_scheduler.py"),
    "worker": ("vllm-ascend", "vllm_ascend/distributed/kv_transfer/kv_p2p/mooncake/pull_worker.py"),
    "push": ("vllm-ascend", "vllm_ascend/distributed/kv_transfer/kv_p2p/mooncake/push_worker.py"),
    "push_scheduler": ("vllm-ascend", "vllm_ascend/distributed/kv_transfer/kv_p2p/mooncake/push_scheduler.py"),
    "manager": ("vllm", "vllm/v1/core/kv_cache_manager.py"),
    "coordinator": ("vllm", "vllm/v1/core/kv_cache_coordinator.py"),
    "single_manager": ("vllm", "vllm/v1/core/single_type_kv_cache_manager.py"),
    "interface": ("vllm", "vllm/v1/kv_cache_interface.py"),
    "aggregate": ("vllm", "vllm/distributed/kv_transfer/kv_connector/utils.py"),
    "base_worker": ("vllm-ascend", "vllm_ascend/distributed/kv_transfer/kv_p2p/mooncake/base_worker.py"),
    "metadata": ("vllm-ascend", "vllm_ascend/distributed/kv_transfer/kv_p2p/mooncake/metadata.py"),
    "ascend_interface": ("vllm-ascend", "vllm_ascend/core/kv_cache_interface.py"),
    "ascend_manager": ("vllm-ascend", "vllm_ascend/core/single_type_kv_cache_manager.py"),
    "kpool": ("vllm-ascend", "vllm_ascend/models/glm5next/kv_cache.py"),
    "glm_model": ("vllm-ascend", "vllm_ascend/models/glm5next/model.py"),
    "glm_kda": ("vllm-ascend", "vllm_ascend/models/glm5next/kda.py"),
    "transfer_utils": ("vllm-ascend", "vllm_ascend/distributed/kv_transfer/kv_p2p/mooncake/utils.py"),
}


def main():
    documents = {}
    provenance = []
    for key, (repo, path) in FILES.items():
        sha = REVISIONS[repo]
        url = f"https://raw.githubusercontent.com/vllm-project/{repo}/{sha}/{path}"
        with urlopen(url, timeout=40) as response:
            raw = response.read()
        source = raw.decode("utf-8")
        ast.parse(source)
        documents[key] = source.splitlines()
        provenance.append({"repo": repo, "commit": sha, "path": path,
                           "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw)})

    excerpts = {}

    def add(key, file, title, why, *, function=None, anchor=None, before=0, count=None, tail=None, class_name=None):
        lines = documents[file]
        start, end = 0, len(lines)
        if function:
            tree = ast.parse("\n".join(lines))
            if class_name:
                tree = next(n for n in ast.walk(tree) if isinstance(n, ast.ClassDef) and n.name == class_name)
            nodes = [n for n in ast.walk(tree)
                     if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == function]
            if len(nodes) != 1:
                raise ValueError(f"Ambiguous function: {file}:{function}")
            node = nodes[0]
            start, end = node.lineno - 1, node.end_lineno
            if tail:
                start = max(start, end - tail)
            if count and not anchor:
                end = min(end, start + count)
        if anchor:
            matches = [i for i in range(start, end) if anchor in lines[i]]
            if len(matches) != 1:
                raise ValueError(f"Ambiguous anchor: {file}:{anchor}")
            start = max(start, matches[0] - before)
            end = min(end, start + count)
        repo, path = FILES[file]
        sha = REVISIONS[repo]
        excerpts[key] = {"title": title, "why": why, "repo": repo, "commit": sha,
                         "path": path, "start": start + 1, "end": end,
                         "url": f"https://github.com/vllm-project/{repo}/blob/{sha}/{path}#L{start+1}-L{end}",
                         "code": "\n".join(lines[start:end])}

    add("proxy", "proxy", "Proxy 构造 P 请求", "max_tokens=1 限制 P 侧生成；do_remote_decode 告诉 connector 后续由远端接续。", function="build_prefill_request")
    add("route", "proxy", "Proxy 将 P 的转移参数放入 D 请求", "沿用原请求数据，把 P 响应中的 kv_transfer_params 交给 D；这里传的是元数据，不是 KV payload。", anchor='kv_transfer_params = response_json.get("kv_transfer_params", {})', before=1, count=14)
    add("budget", "scheduler", "Scheduler 的统一 token 视角", "Prefill 和 Decode 共用调度循环：让 num_computed_tokens 追上当前请求需要处理的 token。", function="schedule", count=34)
    add("lookup", "scheduler", "查询外部 KV 命中", "返回的 token 数是可外部加载的数量；load_kv_async 决定是否先等待传输。", anchor="ext_tokens, load_kv_async = (", before=2, count=18)
    add("matched", "base", "Connector 声明远端可用前缀", "普通 GQA 案例根据 prompt 长度和本地命中计算差额；返回 True 表示异步加载。", function="get_num_new_matched_tokens")
    add("allocate", "scheduler", "为远端 KV 分配本地槽位", "没有安排新的前向计算，也可能需要为外部 KV 分配目标 block；delay_cache_blocks 延后把块视为可复用缓存。", anchor="num_tokens_past_hit = max(num_new_tokens - num_replay_tokens, 0)", count=23)
    add("wait", "scheduler", "进入 WAITING_FOR_REMOTE_KVS", "计数器可能已经更新，但状态仍阻止执行；不能仅凭 num_computed_tokens 判断数据已就绪。", anchor="request.status = RequestStatus.WAITING_FOR_REMOTE_KVS", before=3, count=29)
    add("meta", "pull", "把目标块与远端信息交给 Worker", "Scheduler 构造传输元数据；实际的数据搬运由 Worker 侧执行。", function="build_connector_meta", count=29)
    add("producer", "pull", "P 完成请求，保留 KV 并返回元数据", "request_finished 的返回值同时表达延迟释放和远端访问参数。finished 不等于 block 立即回收。", function="request_finished", tail=42)
    add("load", "worker", "Worker 开始加载远端 KV", "此入口接收调度元数据并建立读取任务；调用开始不等于传输完成。", function="start_load_kv", count=40)
    add("complete", "scheduler", "接收完成与发送完成的不同职责", "finished_recving 使 D 后续可恢复调度；finished_sending 使 P 可以释放之前保留的块。", function="_update_from_kv_xfer_finished")
    add("ready", "scheduler", "从等待远端 KV 回到待调度", "未收到完成信号就跳过；收到后恢复 WAITING（被抢占请求可恢复为 PREEMPTED），仍需预算和容量允许。", function="_handle_blocked_waiting_request", count=20)
    add("tail", "scheduler", "完整 prompt 命中后的尾 token", "普通 GQA 的完整 prompt 命中路径会回退一个 token 计算 logits；模型特定 replay 分支另行处理。", anchor="elif request.num_computed_tokens == request.num_tokens:", before=11, count=15)
    add("free", "scheduler", "请求结束与 KV 释放分离", "Scheduler 先询问 connector 是否延迟释放，再决定是否回收 block。", function="_free_request", tail=19)
    add("push", "push", "逐层 Push 的接入点", "各层 KV 就绪后记录设备事件，提交对应层的 WRITE。", function="save_kv_layer", count=30)
    add("qa-pull-mode", "worker", "按请求或按批次跟踪完成", "request 为默认值，分别跟踪各请求的传输任务；batch 等同批任务结束后发布完成。", function="_get_pull_transfer_mode")
    add("lw-alloc", "push_scheduler", "D 分配后回传目标块信息", "D 将目标块表、端点和 token 范围提交给 metaserver，proxy 再带着这些信息派发 P。", function="update_state_after_alloc", anchor="external_request_id = request.request_id[:-9]", count=30)
    add("lw-done", "push", "等已提交 WRITE 结束后发送 DONE", "通知 Future 等待 WRITE Future 完成，将传输结果交给 D；D 汇总来源完成报告后恢复请求。", function="_send_done_after_transfers")

    add("mg-group", "interface", "Cache Group：共享块表，不等于通信组", "同组层共享调度块表；每层仍有自己的 spec 和实际存储。group ID、rank 与层号分别标识不同对象。", anchor="class KVCacheGroup:", count=23)
    add("mg-spec", "base_worker", "layer → group 与 layer → spec 是两张映射", "spec 去重只在同一个 group 内进行；即使 spec 相等，不同 group 的块表也不能混用。", function="_build_kv_cache_spec_mappings")
    add("mg-capture", "pull", "保留待填充块与完整块表两份快照", "local_block_ids 给出未 hash 的待填充后缀；local_full_block_ids 保留逻辑位置，供滑窗等映射使用。", function="update_state_after_alloc", anchor="if num_external_tokens > 0:", count=14)
    add("mg-truncate", "base", "滑窗组改变 P/D 交接位置", "这个版本检测到 SWA 或状态组时需要截断 P 的最后一个 prompt token；不是所有多组模型都截断。", function="_needs_prefill_token_truncation")
    add("mg-truncate-apply", "base", "P 实际裁剪最后一个输入 token", "在 P 的前缀查找前调整 prompt 长度；D 保持原始 prompt。", function="_truncate_request_for_prefill", count=26)
    add("mg-swa-publish", "pull", "P 发布滑窗后缀时保留位置语义", "按每组 block size 截取窗口后缀，额外保留边界页；数组中的 null 不是可读取的源块。", function="_get_transfer_block_ids")
    add("mg-handshake", "metadata", "Worker 握手：每层地址与所属组", "group_indices、层名、stride、长度等按 layer_names 对齐；每层内部再按 cache tensor（例如 K/V）排列。", anchor="class MooncakeTransferMetadata(", count=29)
    add("mg-register", "base_worker", "注册范围与按层描述符分开管理", "group_indices 决定查哪个块表；base/stride/len 决定该层组件搬哪些字节。注册成功不等于请求 KV 已就绪。", function="register_kv_caches", anchor="group_indices.append(self.layer_name_to_group_index[layer_name])", count=30)
    add("mg-layer-match", "worker", "先按层名匹配 P/D", "本地与远端 layer index 不必相同，group index 也分别从两侧的元数据读取。", function="_build_remote_transfer_layout", anchor="remote_layer_index_by_name = {", count=31)
    add("mg-pair", "worker", "逐层取本地组与远端组的块表", "从 local group 取目标块，从 remote layer 对应的 remote group 取源块；两端 group 下标不必相同。", function="_build_transfer_block_buckets", anchor="group_index = self.group_indices[local_layer_index]", count=37)
    add("mg-swa-align", "worker", "SWA：用逻辑起点对齐两个后缀", "先恢复 P 已发布后缀的起点，再与 D 待填充后缀求交集。不能按两个列表的第零项直接 zip。", function="_compute_group_block_ids", anchor="elif isinstance(spec, SlidingWindowSpec):", count=17)
    add("mg-address", "worker", "块号经过 stride 才变成地址", "READ 包装中的 src_list 填本地地址、dst_list 填远端地址；理解实际读写方向应看 API 语义，不能只看变量名。", function="_append_block_transfer_addresses", count=31)
    add("mg-bucket", "worker", "多个 spec/layer 可合入一个远端 bucket", "一个 cache group 不是一个 Future。这个循环把多个 spec 的地址累积到同一远端端点的一次批量读取。", function="_execute_tp_transfer_bucket", count=49)
    add("mg-read", "worker", "READ 返回与后处理共同构成任务完成", "负返回值抛出异常；成功读取后仍先执行 post_read_actions，Future 完成发生在此任务返回之后。", function="_execute_tp_transfer_bucket", anchor="ret = self.engine.batch_transfer_sync_read(", count=10)
    add("mg-track", "worker", "等待本请求所有已提交 READ 停止", "pending 跟踪的是传输任务 Future，不是 group 数；失败也必须等待已提交读取停止才能发布终态。", function="_track_request", count=42)
    add("mg-result", "worker", "完成和失败标记一起出队", "finished_recving 表示接收工作结束；同时存在 failed_recving 时，不能按成功恢复 decode。", function="get_and_clear_finished_requests")
    add("mg-aggregate", "aggregate", "跨 Worker 聚合请求完成", "remaining_count 的单位是预期 Worker 完成通知，不是 layer、block 或 cache group。", function="aggregate", anchor="def update_finished_set(", count=19)
    add("mg-aggregate-failure", "aggregate", "失败标记等完成聚合后再发布", "先保存失败 request ID，等到全部预期完成反馈到齐，再将失败与终态一起交给 Scheduler。", function="aggregate", anchor="failed_recving = self._failed_recving_pending & finished_recving", before=4, count=19)
    add("mg-ack", "pull", "D 聚合完成后，通知 P 释放", "收到聚合后的 finished_recving 时提交一条 scheduler-to-scheduler 完成通知；P 再将确认转成 finished_sending 走延迟释放路径。", function="update_connector_output")
    add("mg-failed", "scheduler", "多组失败按 request ID 处理", "按策略进入错误终止或重算；重算分支把 num_computed_tokens 清零，不会继续消费部分有效的远端缓存。", function="_handle_failed_recving")
    add("mg-invalid", "scheduler", "多组不能上报无 group 信息的 invalid block ID", "当前 Scheduler 对多 group 的 flat invalid_block_ids 明确报错，要求 failed_recving 这个请求级接口。", function="_handle_invalid_blocks", count=23)

    add("mg-publish-kinds", "base", "P 按 spec 语义发布块表", "普通 attention 按 prompt 裁剪；Mamba 只去投机尾块；circular 保留请求状态页。不能用一个 token 除法处理所有组。", function="_get_transfer_block_ids")
    add("mg-state-pair", "worker", "Mamba：源末态对齐 D 的正式状态槽", "源侧已去掉投机尾块，取最后一项；D 取倒数 num_speculative_blocks+1 项，避开预留槽。", function="_compute_group_block_ids", anchor="elif isinstance(spec, MambaSpec):", count=6)
    add("mg-state-components", "base_worker", "Mamba 逐状态组件构造地址", "基址、shape、dtype 个数必须对应。示例只走对称 TP：逐组件复制 payload；复制态和非对称分片另有分支。", function="_append_mamba_transfer_addresses", anchor="for (local_layer_index, remote_layer_index), transfer_entries in transfer_entries_by_layer.items():", count=43)
    add("mg-state-address", "base_worker", "Mamba 状态块与组件偏移", "每个组件有自己的 base、stride、payload；不是 K/V 固定二元组，也不能把 page padding 当作有效状态。", function="_append_mamba_transfer_addresses", tail=10)
    add("mg-circular-detect", "ascend_interface", "circular 是能力判断，不只是一种类名", "识别 CircularBufferSpec 或 is_circular；uniform 包装要求所有成员都满足。标记为 circular 的 SlidingWindow 子类必须先走状态页规则。", function="is_circular_kv_cache_spec")
    add("mg-ring-pair", "worker", "一个 scheduler ring block 展开成物理块", "两侧必须各一项；展开后的 kernel block 数必须相同。验证通过后按展开序列一一映射。", function="_compute_group_block_ids", anchor="if is_circular_kv_cache_spec(spec):", count=24)
    add("mg-ring-layout", "worker", "Circular 整块传输的布局校验", "除块数外还比较组件 shape 与 payload 长度；stride 可不同，但只有两侧 stride 都等于 payload 时才合并连续复制。", function="_append_spec_transfer_addresses", anchor="if is_circular_kv_cache_spec(spec):", count=22)
    add("mg-mla-scope", "interface", "MLA 的状态表示不同于普通 K/V", "MLA 沿用调度、组索引与完成接口，但 latent cache 的字节布局与 GQA 的 K/V cache 不同。", anchor="class MLAAttentionSpec(AttentionSpec):", count=17)

    add("kv-hybrid", "glm_model", "GLM5.3Flash 按层选择 KDA 或 MLA", "同一模型可含不同缓存语义；group 的最终划分以运行时配置为准。", anchor='is_kda_layer = not is_mtp_layer and _is_kda_layer(config, layer_idx)', count=28)
    add("kv-kda", "glm_kda", "KDA 状态组件的 dtype 与 shape", "Glm5NextLinearAttention 继承 GatedDeltaNetAttention，沿 Mamba 状态接口提供 conv/recurrent 的布局。", anchor='class Glm5NextLinearAttention(GatedDeltaNetAttention):', count=42)
    add("kv-indexer", "kpool", "Indexer cache 的 MLA spec", "完成的压缩池使用独立缓存描述，tokens_per_state 表达压缩比。", function="get_kv_cache_spec", class_name="Glm5NextIndexerCache")
    add("kv-tail", "kpool", "Tail cache 的 circular spec", "未完成池保存在完整 tail 状态页中，传输按 circular 规则处理。", function="get_kv_cache_spec", class_name="Glm5NextTailCache")
    add("kv-regions", "transfer_utils", "按 backing storage 收集注册范围", "同一 storage 的缓存视图汇总成一个覆盖范围，注册对象与逐层请求描述符分别维护。", function="collect_configured_register_regions", count=25)
    add("kv-descriptor", "base_worker", "从 tensor 计算组件描述符", "base、stride 和 payload 分别决定起点、物理块间距与有效复制长度；scale 描述逻辑块到物理块的展开。", function="register_kv_caches", anchor="for cache in caches:", count=9)
    add("kv-mla-page", "base_worker", "MLA 共享页发布物理 span", "满足 shared-page 布局条件时发布覆盖的页描述符，不把 NoPE/RoPE 固定理解成两份独立 KV 分配。", function="register_kv_caches", anchor="if shared_page_metadata is not None and _is_component_major_mla_binding", before=5, count=29)
    add("kv-full-pair", "worker", "无 CP 的 Full / MLA 块映射", "此 Ascend 路径预期相应 FullAttentionSpec 继承接口：先展开块，跳过 P 已计算前缀，再与 D 待填块配对。MLA 的实际字节布局来自注册描述符。", function="_compute_group_block_ids", anchor="remote_start_block_idx = num_computed_tokens // kernel_block_size", before=3, count=5)
    add("kv-expand", "worker", "逻辑 block 展开为 kernel blocks", "scale=1 直接沿用；否则 b 展开为 b*scale 到 b*scale+scale-1。", function="_expand_block_ids")

    add("kv-glm-groups", "glm_groups", "先 attention / tail，再追加 KDA 组", "attention helper 返回 MLA+Indexer、tail 两组；主模型和 MTP 在同一配置时，再追加 3 个 KDA 组。", function="get_glm5_next_kv_cache_groups")
    add("kv-glm-partition", "glm_groups", "按最长连续 KDA 段交错分组", "本模型最长连续 KDA 为 3，34 个层按排序后 offset::3 拆为 12、11、11。", function="_group_glm5_next_mamba_layer_names")
    add("kv-mamba-allocate", "single_manager", "无 prefix cache 时增加投机状态块", "先增加 block_size × 3 个逻辑 token 的空间，再走基类分配；逻辑 B=max_model_len，本例共 4 块。", function="allocate_new_blocks", class_name="MambaManager", count=13)
    add("kv-ring-allocate", "kpool", "每个请求持有一个 ring block", "已有块时不再分配；否则从全局池取一块，供同组各层 ring 使用。", function="_claim_ring_block")
    add("kv-mtp-reuse", "glm_mtp", "同一物理 MTP 层按草拟步复用", "num_nextn_predict_layers=1 时，spec_step_idx 取模始终选择同一个层。", function="forward", class_name="Glm5NextMultiTokenPredictor", anchor="current_step_idx = spec_step_idx % self.num_mtp_layers", before=3, count=13)
    add("kv-block-sizing", "mamba_config", "attention block 覆盖状态页并对齐", "示例原始状态 561152 B，每 token 1024 B，按 lcm(128,4×16)=128 对齐得到 640 tokens。", anchor="alignment_tokens = math.lcm(kernel_block_size, index_kpool * 16)", before=3, count=9)
    add("kv-mamba-reserve", "mamba_abstract", "原生投机预留与 ReplaySSM 的区别", "关闭 ReplaySSM 时预留 num_speculative_tokens 个状态块，本例为 3。", function="get_mamba_num_speculative_blocks")
    add("kv-ring-capacity", "kpool", "ring 的行数不是 block IDs 数量", "压缩比 4 加 MTP lookahead 3，得到每层一个 ring 内部的 7 行。", function="get_kpool_tail_ring_capacity")
    add("tp-layout", "connector", "选择 HND，直接切片传输 KV", "GQA 使用 head 优先布局；MLA 的 latent cache 没有普通 KV-head 分片轴。", function="get_required_kvcache_layout")
    add("tp-head-interval", "worker", "rank 对应的全局 KV-head 区间", "head 多于 rank 时按 head 分片；rank 多于 head 时按复制组归属同一个 head。", function="_get_head_interval")
    add("tp-head-overlap", "worker", "用 head 区间交集得到块内位置", "两侧各自求 head 区间，再求交集；交集起点减去各自起点得到本地 head 偏移。", function="_append_spec_transfer_addresses", anchor="local_head_start, local_head_end = self._get_head_interval(", count=31)
    add("tp-head-bytes", "worker", "head 偏移乘每 head 字节数", "head_len = block_len / num_heads。P/D 的 head_len 相同，块跨度仍分别使用各自 stride。", function="_append_spec_transfer_addresses", anchor="local_head_len = local_block_len // local_num_heads", count=32)
    add("tp-mamba-ranks", "worker", "Mamba TP 分片的源 rank", "大 TP 的多个 rank 提供不同状态片段，D 需要拼齐；小 TP 的一个 rank 可提供多个 D 所需的不同片段。", function="_get_mamba_remote_tp_rank_groups")
    add("tp-conv-projections", "base_worker", "conv 的投影段布局", "Mamba1 单段；Mamba2 按状态宽度与余下两段划分；GDN 的状态宽度对应最后一段。", function="_append_mamba_transfer_addresses", anchor="if mamba_type == MambaAttentionBackendEnum.MAMBA1:", count=41)
    add("tp-conv-slices", "base_worker", "conv 按投影段、逐行生成切片", "切片来自每行中的对应投影通道，不能对整页只做一次比例截断。", function="_append_mamba_transfer_addresses", anchor="address_slices = []", count=32)
    add("tp-state-slices", "base_worker", "recurrent 连续切片与最终组件地址", "大 TP 侧片段更小，k 决定其在另一侧块内的位置；base、block stride、inner offset 分层相加。", function="_append_mamba_transfer_addresses", anchor="elif remote_size > local_size:", count=24)
    add("cp-slot", "slot_mapping", "Virtual Block 内的 owner 与本地位置", "源码用 manager-block 单位算 slot；展开成 kernel block 后，线性 slot 值保持相同。", anchor="virtual_block_size = kv_block_size * CP_SIZE", count=35)
    add("cp-stripes", "worker", "只访问本 D rank 拥有的 stripe", "first_stripe 对齐 D 的 dcp_rank，再以 DCP size 为步长访问；stripe 内以 kernel block size 为步长。", function="_compute_group_block_ids", anchor="first_stripe = start_token // local_interleave", count=14)
    add("cp-block-pair", "worker", "同一全局 token 分别查两侧页表", "P/D 先求自己的本地位置，再查绝对 page；D 使用完整块表，最后按各自 scale 展开。", function="_compute_group_block_ids", anchor="local_token = stripe // local_dcp_size * local_interleave", count=22)
    add("cp-rank-select", "worker", "选择一个完整 DCP 副本组，再按 owner 取 rank", "一组内的 DCP ranks 保存不同序列片段；多组才是同一 head 片段的完整副本。", function="_compute_group_block_ids", anchor="for candidate_tp_ranks in remote_tp_rank_groups:", count=20)
    add("cp-head-groups", "worker", "先匹配 head 片段，再列出它的 DCP ranks", "TP 和 DCP 分别解决 head 与 token 的归属。每个候选组按 DCP rank 排序，供块配对时索引。", function="_get_attention_remote_tp_rank_groups", count=38)
    add("cp-alignment", "worker", "整 kernel block 传输的对齐条件", "两端 kernel block size 相同；I 为 K 的正整数倍，B 为 I 的整数倍。有效 DCP1 按连续序列处理。", function="_compute_group_block_ids", anchor="local_kernel_block_size = local_block_size // local_block_size_scale", count=33)
    add("cp-range", "worker", "传输起点向下对齐，终点为开区间", "当前分支取 min(D prompt-1, P prompt)，无剩余 token 直接返回；边界块仍按整个 kernel block 复制。", function="_compute_group_block_ids", anchor="end_token = min(local_num_prompt_tokens - 1, remote_num_prompt_tokens)", count=8)
    add("kv-align-config", "mamba_config", "align 模式与逻辑 block size", "启用 prefix cache 且 mamba_cache_mode=align 时，Mamba block size 跟随 attention block size；否则取 max_model_len。", anchor='if cache_config.enable_prefix_caching and cache_config.mamba_cache_mode == "align":', count=4)
    add("kv-align-allocate", "single_manager", "align 路径的状态槽与 null 占位", "前缀缓存路径按主模型 token 位置扩展块表，保留正式状态与投机槽；跳过的位置用 null_block 占位。", function="allocate_new_blocks", class_name="MambaManager", count=66)
    add("kv-align-free", "single_manager", "旧状态释放后保留 null 位置", "需要淘汰的旧状态引用交回块池，并将原块表位置替换为 null_block；其余逻辑索引保持不变。", function="_remove_blocks_in_range", class_name="MambaManager")
    add("kv-glm-physical", "glm_groups", "GLM 的 main / small 共享池", "同一物理 slot 通过 layer_stride=0 提供多个层视图；不同缓存组依靠不同 block ID 使用各自的页。", function="get_glm5_next_kv_cache_config")
    add("kv-glm-page-classes", "glm_groups", "两类页大小分别对齐", "MLA 与 KDA 对齐到 main page；Indexer 与 tail 对齐到 small page。每类取所需最大页大小。", function="_align_glm5_next_cache_specs")
    add("kv-state-views", "mamba_abstract", "从一张状态页拆出 conv / recurrent", "每页按组件 shape、dtype 与对齐要求连续放置状态，组件视图共享页跨度；组件有效长度可小于 stride。", function="bind_kv_cache", class_name="MambaBase")
    payload = {"revisions": REVISIONS, "snippets": excerpts}
    (ROOT / "sources.js").write_text("window.PD_SOURCES = " + json.dumps(payload, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    (ROOT / "source-manifest.json").write_text(json.dumps({"files": provenance}, indent=2) + "\n", encoding="utf-8")
    print(f"Extracted {len(excerpts)} verbatim snippets; sources.js = {(ROOT / 'sources.js').stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
