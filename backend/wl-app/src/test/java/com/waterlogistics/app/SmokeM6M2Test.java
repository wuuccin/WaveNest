package com.waterlogistics.app;

import com.waterlogistics.contract.mq.AisMessage;
import com.waterlogistics.contract.mq.UavTelemetry;
import com.waterlogistics.algo.measurement.Geo;
import com.waterlogistics.algo.measurement.RouteMeasurement;
import com.waterlogistics.algo.measurement.TelemetryState;
import com.waterlogistics.monitor.taskstate.TelemetryTaskStateService;
import com.waterlogistics.monitor.track.FlightContextProvider;
import com.waterlogistics.monitor.track.FlightTracker;
import com.waterlogistics.storage.entity.DroneEntity;
import com.waterlogistics.storage.repository.DroneMapper;
import com.waterlogistics.contract.order.OrderView;
import com.waterlogistics.contract.rest.DispatchGate;
import com.waterlogistics.contract.rest.GateSource;
import com.waterlogistics.contract.rest.GateStatus;
import com.waterlogistics.contract.state.OrderStatus;
import com.waterlogistics.contract.state.GoodsStatus;
import com.waterlogistics.dispatch.gate.DispatchGateService;
import com.waterlogistics.dispatch.order.CargoReadyService;
import com.waterlogistics.dispatch.order.OrderAdmissionService;
import com.waterlogistics.dispatch.order.OrderSubmitRequest;
import com.waterlogistics.dispatch.order.OrderSubmitResponse;
import com.waterlogistics.dispatch.prediction.PredictionService;
import com.waterlogistics.contract.order.OrderStateChangedEvent;
import com.waterlogistics.dispatch.queue.CargoGateWaker;
import com.waterlogistics.dispatch.queue.TaskQueueService;
import com.waterlogistics.dispatch.taskstate.FlightPhaseAdvancer;
import com.waterlogistics.dispatch.taskstate.FlightPhaseChangedEvent;
import com.waterlogistics.storage.entity.OrderTaskEntity;
import com.waterlogistics.storage.entity.GoodsEntity;
import com.waterlogistics.storage.repository.GoodsMapper;
import com.waterlogistics.storage.entity.TaskLogEntity;
import com.waterlogistics.storage.param.SysParamLoader;
import com.waterlogistics.storage.repository.OrderTaskMapper;
import com.waterlogistics.storage.repository.TaskLogMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 10-15 序 1／序 6 完成判据冒烟（真实容器中间件：compose 四件套 healthy 前提下运行）：
 * ① SysParamLoader 能读到阈值（宋冰鑫 detect/ 依赖）；② 实体能跑通一次读写；
 * ③ 订单走通「待受理 → 待调度 → 调度中 → 已派发」。测试事务回滚，不污染演示库。
 */
@SpringBootTest(properties = {"wavenest.m2.flight-advance-enabled=false",
        // T1-5 起机巢在南昌航段、仿真器仍在旧域（杨添爻 T1-4 切换前），
        // 仿真 AIS 流会覆盖本测试手喂的船位快照导致候选全灭——关掉仿真流，测试独占喂数
        "wavenest.sim.enabled=false",
        // 货到巢关的后台轮询会与断言抢同一批订单，本类自己按需驱动放行
        "wavenest.m2.cargo-gate-poll-enabled=false"})
@RecordApplicationEvents
@Transactional
class SmokeM6M2Test {

    @Autowired
    private SysParamLoader sysParamLoader;
    @Autowired
    private OrderTaskMapper orderTaskMapper;
    @Autowired
    private GoodsMapper goodsMapper;
    @Autowired
    private TaskLogMapper taskLogMapper;
    @Autowired
    private TaskQueueService taskQueueService;
    @Autowired
    private DispatchGateService dispatchGateService;
    @Autowired
    private OrderAdmissionService admissionService;
    @Autowired
    private PredictionService predictionService;
    @Autowired
    private FlightPhaseAdvancer flightPhaseAdvancer;
    @Autowired
    private ApplicationEvents applicationEvents;
    @Autowired
    private CargoReadyService cargoReadyService;
    @Autowired
    private CargoGateWaker cargoGateWaker;

    @Test
    void confirmDeliveryAfterTelemetryTakeoff(@Autowired TelemetryTaskStateService telemetry,
                                               @Autowired DroneMapper drones) {
        String id = java.util.UUID.randomUUID().toString();
        String droneId = "UAV-" + id;
        DroneEntity drone = new DroneEntity();
        drone.setDroneId(droneId);
        drone.setHomeNestId("NEST-01");
        drone.setStatus("已预占");
        drones.insert(drone);
        OrderTaskEntity order = new OrderTaskEntity();
        order.setOrderId(id);
        order.setShipMmsi("900000004");
        order.setCreateTime(LocalDateTime.now());
        order.setStatus(OrderStatus.DISPATCHED.getValue());
        order.setDroneId(droneId);
        orderTaskMapper.insert(order);
        GoodsEntity cargo = new GoodsEntity();
        cargo.setGoodsId("G-" + id);
        cargo.setOrderId(id);
        cargo.setStatus(GoodsStatus.READY.getValue());
        goodsMapper.insert(cargo);

        var state = new TelemetryState(new UavTelemetry(droneId, 115.86, 28.665, 100, 10, 80, 0,
                System.currentTimeMillis()), "observed", false, "good", List.of(), null, null, "WGS-84", Map.of());
        var end = new Geo.Point(115.86, 28.69);
        var route = new RouteMeasurement.Route(id, 1, List.of(new Geo.Point(115.86, 28.64), end));
        var landing = new RouteMeasurement.Landing("会面点", id, end, 1, 1);
        telemetry.onTelemetry(state, new FlightContextProvider.FlightContext(id, "去程", route, landing),
                new FlightTracker().measure(state, route, landing, false));
        assertThat(orderTaskMapper.selectById(id).getStatus()).isEqualTo(OrderStatus.OUTBOUND.getValue());
        GoodsEntity loaded = goodsMapper.selectById(cargo.getGoodsId());
        assertThat(loaded.getStatus()).isEqualTo(GoodsStatus.LOADED.getValue());
        assertThat(loaded.getDroneId()).isEqualTo(droneId);
        assertThat(drones.selectById(droneId).getStatus()).isEqualTo("执行任务中");

        // 模拟订单已经到达会面点，让回执先于定时推进器触发返航。
        OrderTaskEntity outbound = orderTaskMapper.selectById(id);
        outbound.setStatus(OrderStatus.HANDOVER.getValue());
        orderTaskMapper.updateById(outbound);
        taskQueueService.markHandoverDone(id);
        assertThat(orderTaskMapper.selectById(id).getStatus()).isEqualTo(OrderStatus.RETURNING.getValue());
        assertThat(goodsMapper.selectById(cargo.getGoodsId()).getStatus()).isEqualTo(GoodsStatus.DELIVERED.getValue());
        assertThat(drones.selectById(droneId).getStatus()).isEqualTo("返航中");
    }

    /** 判据：sys_param 有行、关键键可读（含 M6 新增两键）；2026-10-18 改按键断言，不锁总数 */
    @Test
    void sysParamLoaded() {
        Map<String, String> all = sysParamLoader.all();
        // 不锁总数：键数会随 10-18 灌库与后续标定变化；改为逐项断言 23 个必备键存在
        assertThat(all).containsKeys(
            // G 组检测阈值（16 键）
            "offtrackWarningThreshold", "offtrackCriticalThreshold", "offtrackDebounceCount",
            "offtrackClearCount", "offtrackDowngradeCount", "lowBatteryClear", "lowBatterySevere",
            "lowBatteryDowngradeDebounce", "heartbeatLostWindowSec", "heartbeatLossWindowSec",
            "heartbeatCheckIntervalSec", "weatherWindWarningThreshold", "weatherWindCriticalThreshold",
            "weatherWindSurgeThreshold", "weatherSurgeWindowSec", "weatherClearDebounce",
            // PR #6 会面与风况（7 键）
            "droneCruiseSpeedMs", "rendezvousHorizonSec", "rendezvousWindowMarginSec",
            "rendezvousEpsilonSec", "rendezvousMaxIter", "windSpeedMs", "windDirDeg");
        assertThat(all).containsEntry("nestCapacity", "4");
        assertThat(all).containsEntry("forcedStopSlotSec", "900");
        assertThat(all).containsEntry("sepHorizM", "50");
        // getInt/getDouble 通道可用
        assertThat(sysParamLoader.getInt("nestCapacity", 0)).isEqualTo(4);
    }

    /**
     * 判据（C0）：主链自然触发 —— 下单后由 DispatchTrigger 落库、受理，
     * 再由 DispatchOrchestrator 自动完成「组批 → 选机 → 会面 → 派发」，
     * 订单自然走到「已派发」，drone_id／meet_time／meet_lon／meet_lat 均有值，
     * 且 task_log 无「重入队」记录（首次派发不走 requeue）。
     */
    @Test
    void orderStateMachineWalk() {
        // 前置：喂一条 AIS 让该船有预测快照——候选距离过滤（机巢 5km 内）
        // 与会面求解（船轨迹快照）都以真实船位为前提；船位取南昌赣江演示航段
        // 南昌大桥旁（T1-5 起机巢在航段两端，距 NEST-01 约 2.4km、NEST-02 约 4.0km）
        // 船号取用例独占值：演示应用在跑时它的仿真器会把 123456789 的 AIS 发到消息队列，
        // 会覆盖本用例手喂的船位快照，表现为与本用例无关的失败
        predictionService.refresh(new AisMessage(
                "900000003", "冒烟测试船", 115.857937, 28.663776, 5.0, 90.0,
                System.currentTimeMillis()));

        // 下单（C0 自然触发：submit 发事件 → DispatchTrigger 落库＋受理
        //   → DispatchOrchestrator 组批 → 选机 → 会面 → 派发）
        OrderSubmitResponse resp = admissionService.submit(new OrderSubmitRequest(
                "900000003", 5.5, "医疗物资",
                System.currentTimeMillis() + 3_600_000L, "URGENT"));
        assertThat(resp.accepted()).isTrue();
        String orderId = resp.orderId();
        // 系统下单时刻选定货巢 → 货物建行为「未就绪」→ 登记到巢并由轮询放行后才派发。
        // 登记后货物才是「已就绪」，主链不再依赖货物建行即就绪的旧口径。
        OrderTaskEntity submitted = orderTaskMapper.selectById(orderId);
        if (submitted.getCargoNestId() != null && !submitted.getCargoNestId().isBlank()) {
            cargoReadyService.markReady(orderId, submitted.getCargoNestId());
            cargoGateWaker.tick();
        }
        assertThat(goodsMapper.selectById("G-" + orderId + "-1").getStatus())
                .isEqualTo(GoodsStatus.READY.getValue());

        // 自然触发后订单应已到「已派发」，四字段均有值（C0 完成判据）
        OrderTaskEntity after = orderTaskMapper.selectById(orderId);
        assertThat(after.getStatus()).isEqualTo(OrderStatus.DISPATCHED.getValue());
        assertThat(after.getDroneId()).isNotBlank();
        assertThat(after.getMeetTime()).isNotNull();
        assertThat(after.getMeetLon()).isNotNull();
        assertThat(after.getMeetLat()).isNotNull();

        // 状态机违规流转防护：已派发后不允许再受理
        assertThatThrownBy(() -> taskQueueService.accept(after))
            .isInstanceOf(IllegalStateException.class);

        // 首次派发留下四条状态日志和一条规划航迹摘要（M1）；不走重入队。
        List<TaskLogEntity> logs = taskLogMapper.selectList(
            new com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper<TaskLogEntity>()
                .eq(TaskLogEntity::getOrderId, orderId));
        // 新语义：下单时先选定货巢（轨迹第一条），首派要先过货到巢关等货，
        // 货物登记到巢后才放行，因此日志里还有「货到巢关-待货」与一次「重入队」
        assertThat(logs).extracting(TaskLogEntity::getOpType)
                .containsExactly("货巢选定", "订单接入", "受理", "货到巢关-待货", "重入队",
                        "组批调度", "派发", "规划航迹");
        assertThat(logs).extracting(TaskLogEntity::getOpType)
                .filteredOn(op -> "重入队".equals(op)).hasSize(1);

        // F2 飞行阶段推进：把会面时刻回拨到已过时刻，模拟一次完整飞行；
        // 飞行态只追加 task_log，订单态仍停在「已派发」。
        after.setMeetTime(LocalDateTime.ofInstant(
                Instant.ofEpochMilli(System.currentTimeMillis() - 3_600_000L),
                ZoneId.of("Asia/Shanghai")));
        orderTaskMapper.updateById(after);
        flightPhaseAdvancer.tick();

        // D-02／D-14：时间兜底只推进到「返航中」，不写货物「已交付」；
        // 无真实投放回执时订单停在「返航中」等人工确认，不得由时钟推进到「已完成」。
        assertThat(orderTaskMapper.selectById(orderId).getStatus())
                .isEqualTo(OrderStatus.RETURNING.getValue());
        assertThat(goodsMapper.selectById("G-" + orderId + "-1").getStatus())
                .isEqualTo(GoodsStatus.LOADED.getValue());
        flightPhaseAdvancer.tick();
        assertThat(orderTaskMapper.selectById(orderId).getStatus())
                .as("再推一拍仍无回执，不得进入已完成")
                .isEqualTo(OrderStatus.RETURNING.getValue());

        // 后到回执：补落幂等交付凭证（货物「已交付」＋ task_log），下一拍才允许进「已完成」。
        taskQueueService.markHandoverDone(orderId);
        assertThat(goodsMapper.selectById("G-" + orderId + "-1").getStatus())
                .isEqualTo(GoodsStatus.DELIVERED.getValue());
        taskQueueService.markHandoverDone(orderId);
        assertThat(taskLogMapper.selectList(
                new com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper<TaskLogEntity>()
                        .eq(TaskLogEntity::getOrderId, orderId)
                        .eq(TaskLogEntity::getOpType, TaskQueueService.OP_TYPE_DELIVERY_RECEIPT)))
                .as("重复回执幂等，交付凭证只写一次")
                .hasSize(1);
        flightPhaseAdvancer.tick();

        List<TaskLogEntity> flightLogs = taskLogMapper.selectList(
            new com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper<TaskLogEntity>()
                .eq(TaskLogEntity::getOrderId, orderId)
                .in(TaskLogEntity::getToStatus, "去程中", "末段交接中", "返航中", "已完成")
                .orderByAsc(TaskLogEntity::getLogId));
        assertThat(flightLogs).hasSize(4);
        assertThat(flightLogs).extracting(TaskLogEntity::getToStatus)
                .containsExactly("去程中", "末段交接中", "返航中", "已完成");
        assertThat(flightLogs).extracting(TaskLogEntity::getOpType)
                .containsExactly("起飞确认", "进入末段交接", "交接完成", "落巢完成");
        // 八条：货巢选定 ＋ 订单接入 ＋ 受理 ＋ 货到巢关-待货 ＋ 重入队 ＋ 组批调度 ＋ 派发 ＋ 规划航迹
        assertThat(logs).hasSize(8);
        // a41d6fb（-23）起 emit 同事务写 order_task.status：飞行阶段推进即主状态流转，
        // 一次完整飞行后主状态为「已完成」（旧行为「仍停在已派发」已废弃）
        assertThat(orderTaskMapper.selectById(orderId).getStatus())
                .isEqualTo(OrderStatus.FINISHED.getValue());
        assertThat(applicationEvents.stream(OrderStateChangedEvent.class)
                .filter(event -> event.view().orderId().equals(orderId))
                .map(event -> event.view().orderStatus()))
                .containsExactly(OrderStatus.PENDING_ACCEPT, OrderStatus.WAIT_DISPATCH,
                        OrderStatus.ACCEPTED_WAIT_WAKE, OrderStatus.WAIT_DISPATCH,
                        OrderStatus.DISPATCHING, OrderStatus.DISPATCHED);
        assertThat(applicationEvents.stream(FlightPhaseChangedEvent.class)
                .filter(event -> event.view().orderId().equals(orderId))
                .map(event -> event.view().orderStatus()))
                .containsExactly(OrderStatus.OUTBOUND, OrderStatus.HANDOVER,
                        OrderStatus.RETURNING, OrderStatus.FINISHED);
        OrderView snapshot = admissionService.listOrders().stream()
                .filter(view -> view.orderId().equals(orderId))
                .findFirst().orElseThrow();
        assertThat(snapshot.orderStatus()).isEqualTo(OrderStatus.FINISHED);
        assertThat(snapshot.stateVersion()).isEqualTo(flightLogs.get(3).getLogId() + 1L);
        // 订单视图必须一直带着系统选定的货巢：状态流转帧与飞行阶段帧都会并进内存快照，
        // 任何一帧漏带货巢都会把它抹成空，前端随即显示「未指定货巢」，
        // 「登记货物到巢」的入口也随之消失，演示会卡在等货态
        assertThat(snapshot.cargoNestId())
                .as("订单视图的货巢不得在状态流转后被抹空")
                .isEqualTo(submitted.getCargoNestId());

        // 重派复用同一 orderId：上一周期的飞行日志不得让新周期直接判完成。
        // a41d6fb（-23）起主状态随飞行阶段走到「已完成」，requeue 白名单不含已完成
        // （物理约束：完成单不可直接重入队）——先模拟落巢回收把主状态置回「已派发」，
        // 再走 requeue → startDispatch → dispatch 的重派序列
        OrderTaskEntity forRedispatch = orderTaskMapper.selectById(orderId);
        forRedispatch.setStatus(OrderStatus.DISPATCHED.getValue());
        orderTaskMapper.updateById(forRedispatch);
        // 第二个派发周期：第一周期已凭真实回执交付，真实业务不能把同一货物再装机。
        // 本段只验证周期缓存边界，因此显式重置测试货物夹具；
        // 重置后交付凭证失效，第二周期同样必须凭本周期的真实回执才能进「已完成」。
        // 货巢口径下门关还要看货物位置是否在货巢上，因此位置一并重置回货巢：
        // 货物已交付（位置随交付改写）时，重派会被门关判为「货未到巢」而停在等货，
        // 派不到机——这正是新口径要拦住的情形。
        GoodsEntity goodsForSecondCycle = goodsMapper.selectById("G-" + orderId + "-1");
        goodsForSecondCycle.setStatus(GoodsStatus.READY.getValue());
        goodsForSecondCycle.setDroneId(null);
        goodsForSecondCycle.setLocation(submitted.getCargoNestId());
        goodsMapper.updateById(goodsForSecondCycle);
        String droneId = after.getDroneId();
        BigDecimal meetLon = after.getMeetLon();
        BigDecimal meetLat = after.getMeetLat();
        taskQueueService.requeue(orderId);
        taskQueueService.startDispatch(orderId);
        taskQueueService.dispatch(orderId, droneId,
                LocalDateTime.ofInstant(Instant.ofEpochMilli(System.currentTimeMillis() - 7_200_000L),
                        ZoneId.of("Asia/Shanghai")));
        // T1-6：队列侧不再回填会面点坐标（会面帧与坐标回填归编排器统一发布）；
        // 本冒烟绕开编排器直驱队列，此处模拟编排器把会面点写回，供飞行推进读取。
        OrderTaskEntity redispatchedOrder = orderTaskMapper.selectById(orderId);
        redispatchedOrder.setMeetLon(meetLon);
        redispatchedOrder.setMeetLat(meetLat);
        orderTaskMapper.updateById(redispatchedOrder);
        flightPhaseAdvancer.tick();
        // D-14 对每个派发周期分别生效：第二周期无本周期回执仍停在「返航中」，
        // 补真实回执后再推一拍才进「已完成」（交付凭证按货物当前状态判幂等）。
        assertThat(orderTaskMapper.selectById(orderId).getStatus())
                .isEqualTo(OrderStatus.RETURNING.getValue());
        taskQueueService.markHandoverDone(orderId);
        flightPhaseAdvancer.tick();

        List<TaskLogEntity> secondFlightLogs = taskLogMapper.selectList(
            new com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper<TaskLogEntity>()
                .eq(TaskLogEntity::getOrderId, orderId)
                .in(TaskLogEntity::getToStatus, "去程中", "末段交接中", "返航中", "已完成")
                .orderByAsc(TaskLogEntity::getLogId));
        assertThat(secondFlightLogs).hasSize(8);
        assertThat(secondFlightLogs.subList(4, 8)).extracting(TaskLogEntity::getToStatus)
                .containsExactly("去程中", "末段交接中", "返航中", "已完成");
        OrderView redispatched = admissionService.listOrders().stream()
                .filter(view -> view.orderId().equals(orderId))
                .findFirst().orElseThrow();
        assertThat(redispatched.orderStatus()).isEqualTo(OrderStatus.FINISHED);
        // 重派第二周期同样以 emit 写主状态：二次飞行完成后仍为「已完成」
        assertThat(orderTaskMapper.selectById(orderId).getStatus())
                .isEqualTo(OrderStatus.FINISHED.getValue());
    }

    /** 判据：闸门口径（22 §3.2）——正常放行 / 熔断回显契约 record */
    @Test
    void gateContractEcho() {
        DispatchGate normal = dispatchGateService.summary();
        assertThat(normal.gateStatus()).isEqualTo(GateStatus.NORMAL);
        assertThat(normal.gateSources()).isEmpty();
        assertThat(normal.isBroken()).isFalse();

        dispatchGateService.trip(GateSource.MANUAL);
        DispatchGate broken = dispatchGateService.summary();
        assertThat(broken.gateStatus()).isEqualTo(GateStatus.BROKEN);
        assertThat(broken.gateSources()).containsExactly(GateSource.MANUAL);
        assertThat(broken.isBroken()).isTrue();

        dispatchGateService.clear(GateSource.MANUAL);
        assertThat(dispatchGateService.summary().gateStatus()).isEqualTo(GateStatus.NORMAL);
    }

    /**
     * B3 判据：组批入口查闸门。熔断时新单转「已受理待唤醒」而非拒单；
     * 闸门解除后可重入队调度。
     */
    @Test
    void gateCutoff_deferredNotRejected() {
        try {
            // 熔断
            dispatchGateService.trip(GateSource.AUTO);

            // 下单：自然触发到 startDispatch 时闸门熔断 → 已受理待唤醒（不拒单）
            OrderSubmitResponse resp = admissionService.submit(new OrderSubmitRequest(
                    "223456789", 3.0, "食品",
                    System.currentTimeMillis() + 3_600_000L, "NORMAL"));
        assertThat(resp.accepted()).isTrue();
            String orderId = resp.orderId();

            OrderTaskEntity deferred = orderTaskMapper.selectById(orderId);
            assertThat(deferred.getStatus())
                .isEqualTo(OrderStatus.ACCEPTED_WAIT_WAKE.getValue());
            // 新语义：系统选巢后货物建行为「未就绪」；本用例只验闸门口径，
            // 派单前先把货登记到巢（不 tick——派单由本用例自己 startDispatch 驱动）
            if (deferred.getCargoNestId() != null && !deferred.getCargoNestId().isBlank()) {
                cargoReadyService.markReady(orderId, deferred.getCargoNestId());
            }

            // 解除熔断后重入队 → 待调度 → 调度中
            dispatchGateService.clear(GateSource.AUTO);
            taskQueueService.requeue(orderId);
            assertThat(orderTaskMapper.selectById(orderId).getStatus())
                .isEqualTo(OrderStatus.WAIT_DISPATCH.getValue());

            taskQueueService.startDispatch(orderId);
            assertThat(orderTaskMapper.selectById(orderId).getStatus())
                .isEqualTo(OrderStatus.DISPATCHING.getValue());
        } finally {
            dispatchGateService.reset();
        }
    }
}
